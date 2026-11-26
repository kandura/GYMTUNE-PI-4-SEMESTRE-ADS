import asyncio
import hashlib
import importlib
import os
import sys
import time
import traceback
from http.cookies import SimpleCookie
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi.testclient import TestClient
from pydantic import SecretStr
from pwdlib import PasswordHash
from sqlalchemy import create_engine, event, inspect, select, text, update
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, Settings, get_engine, get_session
from app.main import app, limitar_corpo_login, serializador_sessao, validar_sessao
from app.users import CredenciaisInvalidasError, SessaoUsuario, Unidade, Usuario, UsuarioCadastro, UsuarioRepository, UsuarioService

IDENTIFICADOR_TESTE = "0123456789abcdef0123456789abcdef"
TOKEN_TESTE = "a" * 64


@pytest.fixture
def engine():
    database_url = os.getenv("TEST_DATABASE_URL")
    if database_url:
        url = make_url(database_url)
        if url.get_backend_name() != "postgresql" or url.database != "fitbeat_test":
            pytest.fail("Use somente o banco PostgreSQL isolado fitbeat_test.")
        database_engine = create_engine(database_url)
    else:
        database_engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        @event.listens_for(database_engine, "connect")
        def ativar_chaves_estrangeiras(connection, connection_record):
            cursor = connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    try:
        inspector = inspect(database_engine)
        if database_engine.dialect.name == "postgresql":
            with database_engine.connect() as connection:
                if connection.scalar(text("SELECT current_database()")) != "fitbeat_test":
                    pytest.fail("Use somente o banco PostgreSQL isolado fitbeat_test.")
        for schema in inspector.get_schema_names():
            if schema == "information_schema" or schema.startswith("pg_"):
                continue
            objects = inspector.get_table_names(schema=schema) + inspector.get_view_names(schema=schema)
            if database_engine.dialect.name == "postgresql":
                objects += inspector.get_materialized_view_names(schema=schema)
                objects += inspector.get_sequence_names(schema=schema)
            if objects:
                pytest.fail("O banco de testes deve estar vazio; nenhum objeto preexistente sera apagado.")
        Base.metadata.create_all(database_engine, checkfirst=False)
        try:
            yield database_engine
        finally:
            Base.metadata.drop_all(database_engine)
    finally:
        database_engine.dispose()


@pytest.fixture
def unidade_demonstracao(engine):
    with Session(engine) as session:
        session.add(Unidade(nome="Outra unidade"))
        session.flush()
        unidade = Unidade(nome="Unidade de demonstração")
        session.add(unidade)
        session.flush()
        unidade_id = unidade.id
        session.commit()
        return unidade_id


@pytest.fixture
def client(engine, monkeypatch, unidade_demonstracao):
    def override_session():
        with Session(engine) as session:
            yield session

    monkeypatch.setattr("app.main.get_engine", lambda: engine)
    app.dependency_overrides[get_session] = override_session
    try:
        with TestClient(app, client=("127.0.0.1", 50000)) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


@pytest.mark.parametrize(
    "database_url",
    [
        None,
        "invalid-secret-test",
        "invalid-secret-test://localhost/db",
        "postgresql+psycopg://invalid-secret-test@localhost",
        "postgresql+psycopg:///db",
    ],
)
def test_inicializacao_recusa_configuracao_ausente_ou_invalida(monkeypatch, database_url):
    monkeypatch.setattr("app.database.get_settings", lambda: Settings(_env_file=None, database_url=database_url))
    get_engine.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="DATABASE_URL ausente ou invalida") as error:
            with TestClient(app):
                pass
        assert "invalid-secret-test" not in "".join(traceback.format_exception(error.value))
    finally:
        get_engine.cache_clear()


@pytest.fixture
def cadastro():
    return {"nome_completo": " Leonardo Souza ", "email": "LEONARDO@example.com", "senha": "Senha-ficticia-123"}


@pytest.fixture
def sessao_configurada(monkeypatch):
    settings = Settings(
        _env_file=None,
        session_secret_key="chave-ficticia-exclusiva-para-testes-123",
        session_cookie_secure=True,
    )
    monkeypatch.setattr("app.main.get_settings", lambda: settings)
    return settings


@pytest.fixture
def client_sessao(client, sessao_configurada):
    sessao_configurada.session_cookie_secure = False
    return client


@pytest.fixture
def usuario_autenticado(client_sessao, cadastro):
    resposta = client_sessao.post("/users", json=cadastro)
    assert resposta.status_code == 201
    usuario = resposta.json()
    resposta_login = client_sessao.post(
        "/auth/login",
        json={"email": cadastro["email"], "password": cadastro["senha"], "rememberMe": False},
    )
    assert resposta_login.status_code == 204
    return usuario


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_pagina_cadastro(client):
    response = client.get("/")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert 'id="cadastro-form"' in response.text
    assert 'fetch("/users"' in response.text
    assert "DATABASE_URL" not in response.text


def test_cadastro_persiste_usuario_com_hash(client, engine, cadastro, unidade_demonstracao):
    response = client.post("/users", json=cadastro)
    assert response.status_code == 201
    body = response.json()
    assert body["nome_completo"] == "Leonardo Souza"
    assert body["email"] == "leonardo@example.com"
    assert body["tipo_perfil"] == "aluno"
    assert body["ativo"] is True
    assert "senha" not in body
    assert "senha_hash" not in body
    assert "unidade_id" not in body
    with Session(engine) as session:
        usuario = session.scalar(select(Usuario).where(Usuario.id == body["id"]))
        assert usuario is not None
        assert usuario.unidade_id == unidade_demonstracao
        assert session.scalar(select(Unidade.id).order_by(Unidade.id).limit(1)) != unidade_demonstracao
        assert usuario.senha_hash != cadastro["senha"]
        assert PasswordHash.recommended().verify(cadastro["senha"], usuario.senha_hash)


@pytest.mark.parametrize("alteracao", ["renomear", "duplicar"])
def test_cadastro_bloqueia_alteracao_concorrente_de_unidade(tmp_path, monkeypatch, cadastro, alteracao):
    database_engine = create_engine(f"sqlite:///{tmp_path / 'concorrencia.db'}", connect_args={"timeout": 0.1})
    try:
        Base.metadata.create_all(database_engine)
        with Session(database_engine) as session:
            session.add(Unidade(nome="Unidade de demonstração"))
            session.commit()

        buscar = UsuarioRepository.buscar_unidade_demonstracao

        def buscar_com_alteracao_concorrente(repository):
            unidade = buscar(repository)
            with pytest.raises(OperationalError) as error:
                with database_engine.begin() as connection:
                    if alteracao == "renomear":
                        connection.execute(update(Unidade).where(Unidade.id == unidade.id).values(nome="Renomeada"))
                    else:
                        connection.execute(Unidade.__table__.insert().values(nome="Unidade de demonstração"))
            assert error.value.orig.sqlite_errorcode in (5, 6)
            return unidade

        monkeypatch.setattr(UsuarioRepository, "buscar_unidade_demonstracao", buscar_com_alteracao_concorrente)
        with Session(database_engine) as session:
            usuario = UsuarioService(UsuarioRepository(session), PasswordHash.recommended()).cadastrar(
                UsuarioCadastro(**cadastro)
            )
            assert usuario.unidade_id is not None
        with database_engine.begin() as connection:
            if alteracao == "renomear":
                connection.execute(update(Unidade).where(Unidade.id == usuario.unidade_id).values(nome="Renomeada"))
            else:
                connection.execute(Unidade.__table__.insert().values(nome="Unidade de demonstração"))
    finally:
        database_engine.dispose()


@pytest.mark.parametrize("alteracao", ["renomear", "duplicar"])
def test_postgresql_bloqueia_alteracao_concorrente_de_unidade(client, engine, monkeypatch, cadastro, alteracao):
    if engine.dialect.name != "postgresql":
        pytest.skip("Teste especifico de PostgreSQL.")

    buscar = UsuarioRepository.buscar_unidade_demonstracao
    unidade_ids = []

    def buscar_com_alteracao_concorrente(repository):
        unidade = buscar(repository)
        unidade_ids.append(unidade.id)
        with pytest.raises(OperationalError) as error:
            with engine.begin() as connection:
                connection.execute(text("SET LOCAL lock_timeout = '100ms'"))
                if alteracao == "renomear":
                    connection.execute(update(Unidade).where(Unidade.id == unidade.id).values(nome="Renomeada"))
                else:
                    connection.execute(Unidade.__table__.insert().values(nome="Unidade de demonstração"))
        assert error.value.orig.sqlstate == "55P03"
        return unidade

    monkeypatch.setattr(UsuarioRepository, "buscar_unidade_demonstracao", buscar_com_alteracao_concorrente)
    assert client.post("/users", json=cadastro).status_code == 201
    with engine.begin() as connection:
        if alteracao == "renomear":
            connection.execute(update(Unidade).where(Unidade.id == unidade_ids[0]).values(nome="Renomeada"))
        else:
            connection.execute(Unidade.__table__.insert().values(nome="Unidade de demonstração"))


def test_fixture_recusa_banco_migrado_sem_apagar_dados(tmp_path, monkeypatch):
    database_url = f"sqlite:///{tmp_path / 'preexistente.db'}"
    database_engine = create_engine(database_url)
    try:
        Base.metadata.create_all(database_engine)
        with Session(database_engine) as session:
            session.add(Unidade(nome="Unidade de demonstração"))
            session.commit()
        with database_engine.begin() as connection:
            connection.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)"))
            connection.execute(text("INSERT INTO alembic_version VALUES ('0002')"))
    finally:
        database_engine.dispose()

    criar_engine = create_engine
    monkeypatch.delenv("TEST_DATABASE_URL", raising=False)
    monkeypatch.setattr(sys.modules[__name__], "create_engine", lambda *args, **kwargs: criar_engine(database_url))
    with pytest.raises(pytest.fail.Exception, match="banco de testes deve estar vazio"):
        next(engine.__wrapped__())

    database_engine = criar_engine(database_url)
    try:
        with Session(database_engine) as session:
            assert session.scalar(select(Unidade.nome)) == "Unidade de demonstração"
            assert session.scalar(text("SELECT version_num FROM alembic_version")) == "0002"
    finally:
        database_engine.dispose()


@pytest.mark.parametrize(
    ("situacao", "mensagem"),
    [
        ("ausente", "Unidade de demonstracao ausente."),
        ("duplicada", "Unidade de demonstracao duplicada."),
    ],
)
def test_cadastro_exige_unica_unidade_demonstracao(
    client, engine, cadastro, unidade_demonstracao, caplog, situacao, mensagem
):
    with Session(engine) as session:
        if situacao == "ausente":
            unidade = session.get(Unidade, unidade_demonstracao)
            assert unidade is not None
            session.delete(unidade)
        else:
            session.add(Unidade(nome="Unidade de demonstração"))
        session.commit()

    response = client.post("/users", json=cadastro)
    assert response.status_code == 503
    assert response.json() == {"detail": "Unidade de demonstracao indisponivel."}
    assert mensagem in caplog.text
    with Session(engine) as session:
        assert session.scalar(select(Usuario).where(Usuario.email == "leonardo@example.com")) is None


def test_email_duplicado_tem_precedencia_sobre_unidade_ausente(client, engine, cadastro, unidade_demonstracao):
    assert client.post("/users", json=cadastro).status_code == 201
    with Session(engine) as session:
        unidade = session.get(Unidade, unidade_demonstracao)
        assert unidade is not None
        usuario = session.scalar(select(Usuario).where(Usuario.email == "leonardo@example.com"))
        assert usuario is not None
        usuario.unidade_id = None
        session.delete(unidade)
        session.commit()
    assert client.post("/users", json=cadastro).status_code == 409


def test_falha_de_banco_nao_cria_usuario(client, engine, cadastro, monkeypatch):
    def falhar_busca(self, email):
        raise OperationalError("SELECT", {}, Exception("Falha de conexao"))

    monkeypatch.setattr(UsuarioRepository, "buscar_por_email", falhar_busca)
    response = client.post("/users", json=cadastro)
    assert response.status_code == 503
    with Session(engine) as session:
        assert session.scalar(select(Usuario).where(Usuario.email == "leonardo@example.com")) is None


def test_usuario_pode_ser_associado_a_unidade(client, engine, cadastro):
    response = client.post("/users", json=cadastro)
    assert response.status_code == 201
    usuario_id = response.json()["id"]
    with Session(engine) as session:
        unidade = Unidade(nome="Unidade de teste")
        session.add(unidade)
        session.flush()
        unidade_id = unidade.id
        usuario = session.get(Usuario, usuario_id)
        assert usuario is not None
        usuario.unidade_id = unidade_id
        session.commit()
    with Session(engine) as session:
        usuario = session.get(Usuario, usuario_id)
        assert usuario is not None
        assert usuario.unidade_id == unidade_id


def test_email_duplicado_independente_de_maiusculas(client, cadastro):
    assert client.post("/users", json=cadastro).status_code == 201
    cadastro["email"] = " leonardo@EXAMPLE.COM "
    response = client.post("/users", json=cadastro)
    assert response.status_code == 409
    assert response.json() == {"detail": "Email ja cadastrado."}


@pytest.mark.parametrize(
    ("field", "value"),
    [("email", "email-invalido"), ("senha", "curta"), ("nome_completo", " "), ("senha", "a" * 129)],
)
def test_cadastro_invalido_nao_expoe_senha(client, cadastro, field, value):
    cadastro[field] = value
    response = client.post("/users", json=cadastro)
    assert response.status_code == 422
    assert cadastro["senha"] not in response.text
    assert all("input" not in error for error in response.json()["detail"])


@pytest.mark.parametrize(("campo", "valor"), [("tipo_perfil", "administrador"), ("unidade_id", 1)])
def test_cliente_nao_pode_escolher_perfil_ou_unidade(client, cadastro, campo, valor):
    cadastro[campo] = valor
    response = client.post("/users", json=cadastro)
    assert response.status_code == 422
    assert cadastro["senha"] not in response.text


@pytest.mark.parametrize(("remember", "secure"), [(False, True), (True, True), (False, False)])
def test_login_emite_cookie_assinado(client, engine, cadastro, sessao_configurada, remember, secure):
    sessao_configurada.session_cookie_secure = secure
    cadastro_response = client.post("/users", json=cadastro)
    assert cadastro_response.status_code == 201
    usuario_id = cadastro_response.json()["id"]

    antes = datetime.now(timezone.utc)
    response = client.post(
        "/auth/login",
        json={"email": "  LEONARDO@example.com  ", "password": cadastro["senha"], "rememberMe": remember},
    )
    depois = datetime.now(timezone.utc)
    assert response.status_code == 204
    assert response.content == b""
    cookie = SimpleCookie()
    cookie.load(response.headers["set-cookie"])
    morsel = cookie["fitbeat_session"]
    assert morsel["httponly"]
    assert bool(morsel["secure"]) is secure
    assert morsel["samesite"].lower() == "lax"
    assert morsel["path"] == "/"
    assert morsel["max-age"] == ("604800" if remember else "")
    assert morsel["expires"] == ""
    dados = serializador_sessao().loads(morsel.value)
    token = dados["token_sessao"]
    token_hash = hashlib.sha256(token.encode("ascii")).hexdigest()
    with Session(engine) as session:
        usuario = session.get(Usuario, usuario_id)
        assert usuario is not None
        identificador = usuario.identificador_sessao
        sessao = session.get(SessaoUsuario, token_hash)
        assert sessao is not None
        assert sessao.usuario_id == usuario_id
        expiracao = sessao.expira_em
        if expiracao.tzinfo is None:
            expiracao = expiracao.replace(tzinfo=timezone.utc)
        prazo = timedelta(seconds=604800 if remember else 28800)
        assert antes + prazo <= expiracao <= depois + prazo
        assert session.get(SessaoUsuario, token) is None
    assert len(token) == 64
    assert dados == {"user_id": usuario_id, "identificador_sessao": identificador, "token_sessao": token, "remember_me": remember}
    assert validar_sessao(morsel.value) == (usuario_id, identificador, token)
    assert cadastro["senha"] not in response.headers["set-cookie"]
    assert "leonardo@example.com" not in response.headers["set-cookie"]


def test_login_credenciais_invalidas_sao_equivalentes(client, engine, cadastro, sessao_configurada, monkeypatch):
    assert client.post("/users", json=cadastro).status_code == 201
    from app.main import hash_ficticio, password_hash

    hashes_verificados = []
    verificar = password_hash.verify

    def verificar_com_registro(password, password_hash_value):
        hashes_verificados.append(password_hash_value)
        return verificar(password, password_hash_value)

    monkeypatch.setattr(password_hash, "verify", verificar_com_registro)
    incorreta = client.post(
        "/auth/login",
        json={"email": "leonardo@example.com", "password": "senha-incorreta", "rememberMe": False},
    )
    inexistente = client.post(
        "/auth/login",
        json={"email": "inexistente@example.com", "password": "senha-incorreta", "rememberMe": False},
    )
    with Session(engine) as session:
        usuario = session.scalar(select(Usuario).where(Usuario.email == "leonardo@example.com"))
        assert usuario is not None
        usuario.ativo = False
        session.commit()
    inativo = client.post(
        "/auth/login",
        json={"email": "leonardo@example.com", "password": cadastro["senha"], "rememberMe": False},
    )
    assert len(hashes_verificados) == 3
    assert hashes_verificados[1] == hash_ficticio
    for response in (incorreta, inexistente, inativo):
        assert response.status_code == 401
        assert response.json() == {"detail": "Email ou senha invalidos."}
        assert "set-cookie" not in response.headers
        assert cadastro["senha"] not in response.text
        assert "senha-incorreta" not in response.text


def test_login_hash_armazenado_invalido_nao_expoe_dados(client, engine, cadastro, sessao_configurada, caplog):
    assert client.post("/users", json=cadastro).status_code == 201
    with Session(engine) as session:
        usuario = session.scalar(select(Usuario).where(Usuario.email == "leonardo@example.com"))
        assert usuario is not None
        usuario.senha_hash = "hash-ficticio-invalido"
        usuario.ativo = False
        session.commit()
    response = client.post(
        "/auth/login",
        json={"email": "leonardo@example.com", "password": cadastro["senha"], "rememberMe": False},
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "Email ou senha invalidos."}
    assert "set-cookie" not in response.headers
    assert "Hash de senha armazenado com formato invalido." in caplog.text
    assert "hash-ficticio-invalido" not in caplog.text
    assert cadastro["senha"] not in caplog.text


@pytest.mark.parametrize("chave", [None, "", "curta", " " * 40])
def test_login_sem_chave_valida_nao_emite_cookie(client, cadastro, monkeypatch, chave):
    settings = Settings(_env_file=None, session_secret_key=chave)
    monkeypatch.setattr("app.main.get_settings", lambda: settings)
    assert client.get("/health").status_code == 200
    assert client.post("/users", json=cadastro).status_code == 201
    response = client.post(
        "/auth/login",
        json={"email": cadastro["email"], "password": cadastro["senha"], "rememberMe": False},
    )
    assert response.status_code == 503
    assert response.json() == {"detail": "Sessao indisponivel."}
    assert "set-cookie" not in response.headers
    with pytest.raises(RuntimeError, match="Chave de sessao ausente ou invalida"):
        validar_sessao("cookie-ficticio")
    with pytest.raises(RuntimeError, match="Chave de sessao ausente ou invalida"):
        validar_sessao(None)


def test_login_sem_chave_nao_verifica_credenciais(client, cadastro, monkeypatch):
    settings = Settings(_env_file=None, session_secret_key=None)
    monkeypatch.setattr("app.main.get_settings", lambda: settings)
    assert client.post("/users", json=cadastro).status_code == 201

    def nao_autenticar(*args):
        pytest.fail("A senha nao deve ser verificada sem chave de sessao.")

    monkeypatch.setattr(UsuarioService, "autenticar", nao_autenticar)
    for password in (cadastro["senha"], "senha-incorreta"):
        response = client.post("/auth/login", json={"email": cadastro["email"], "password": password})
        assert response.status_code == 503
        assert response.json() == {"detail": "Sessao indisponivel."}


def test_login_recusa_senha_e_corpo_grandes(client, sessao_configurada, monkeypatch):
    def nao_autenticar(*args):
        pytest.fail("A senha grande nao deve ser verificada.")

    monkeypatch.setattr(UsuarioService, "autenticar", nao_autenticar)
    response = client.post("/auth/login", json={"email": "teste@example.com", "password": "a" * 129})
    assert response.status_code == 422
    response = client.post("/auth/login", content=b"a" * (1024 * 1024))
    assert response.status_code == 413


def test_login_aceita_limites_exatos_de_senha_e_corpo(client, sessao_configurada, monkeypatch):
    def autenticar(self, dados, hash_ficticio):
        assert len(dados.password) == 128
        raise CredenciaisInvalidasError()

    monkeypatch.setattr(UsuarioService, "autenticar", autenticar)
    corpo = ('{"email":"teste@example.com","password":"' + "a" * 128 + '"}').encode()
    corpo += b" " * (16 * 1024 - len(corpo))
    resposta = client.post("/auth/login", content=corpo, headers={"content-type": "application/json"})
    assert resposta.status_code == 401
    assert client.post("/auth/login", content=corpo + b" ").status_code == 413


def test_login_limita_corpo_em_blocos_sem_confiar_no_cabecalho():
    async def verificar():
        recebido = []
        chamadas = []
        mensagens = iter([
            {"type": "http.request", "body": b"a" * 8192, "more_body": True},
            {"type": "http.request", "body": b"b" * 8192, "more_body": True},
            {"type": "http.request", "body": b"c", "more_body": False},
        ])

        async def receive():
            return next(mensagens)

        async def send(message):
            recebido.append(message)

        async def aplicacao(scope, receive, send):
            chamadas.append(True)

        scope = {"type": "http", "method": "POST", "path": "/auth/login", "headers": [(b"content-length", b"1")]}
        await limitar_corpo_login(aplicacao)(scope, receive, send)
        assert not chamadas
        assert recebido[0]["status"] == 413

    asyncio.run(verificar())


def test_limite_de_login_por_conta_e_janela(client, engine, sessao_configurada, monkeypatch):
    verificacoes = []
    agora = [1_800_000_000.0]
    scalar = Session.scalar

    def relogio(session, statement, *args, **kwargs):
        if "clock_timestamp()" in str(statement) or "julianday('now')" in str(statement):
            return agora[0]
        return scalar(session, statement, *args, **kwargs)

    def autenticar(self, dados, hash_ficticio):
        verificacoes.append(dados.email)
        return Usuario(id=1, identificador_sessao=IDENTIFICADOR_TESTE)

    with Session(engine) as session:
        session.add(Usuario(id=1, nome_completo="Teste", email="teste@example.com", senha_hash="hash-ficticio",
                            identificador_sessao=IDENTIFICADOR_TESTE))
        session.commit()
    monkeypatch.setattr(Session, "scalar", relogio)
    monkeypatch.setattr(UsuarioService, "autenticar", autenticar)
    dados = {"email": "teste@example.com", "password": "senha-ficticia"}
    with TestClient(app, client=("127.0.0.2", 50000)) as outra_origem:
        for numero in range(5):
            resposta = (client if numero % 2 == 0 else outra_origem).post("/auth/login", json=dados)
            assert resposta.status_code == 204
        assert outra_origem.post("/auth/login", json=dados).status_code == 429
        assert len(verificacoes) == 5
        agora[0] += 899.999
        assert client.post("/auth/login", json=dados).status_code == 429
        agora[0] += 0.001
        assert client.post("/auth/login", json=dados).status_code == 204
        assert len(verificacoes) == 6


def test_limite_de_login_por_origem_independe_da_conta(client, sessao_configurada, monkeypatch):
    verificacoes = []

    def autenticar(self, dados, hash_ficticio):
        verificacoes.append(dados.email)
        raise CredenciaisInvalidasError()

    monkeypatch.setattr(UsuarioService, "autenticar", autenticar)
    for numero in range(30):
        resposta = client.post("/auth/login", json={"email": f"teste{numero}@example.com", "password": "incorreta"})
        assert resposta.status_code == 401
    with TestClient(app, client=("::ffff:127.0.0.1", 50000)) as mesma_origem:
        assert mesma_origem.post("/auth/login", json={"email": "novo@example.com", "password": "x"}).status_code == 429
    with TestClient(app, client=("127.0.0.2", 50000)) as outra_origem:
        assert outra_origem.post("/auth/login", json={"email": "novo@example.com", "password": "x"}).status_code == 401
    assert len(verificacoes) == 31


def test_limite_de_login_postgresql_e_atomico(client, engine, sessao_configurada, monkeypatch):
    if engine.dialect.name != "postgresql":
        pytest.skip("Teste especifico de PostgreSQL.")

    def autenticar(self, dados, hash_ficticio):
        raise CredenciaisInvalidasError()

    monkeypatch.setattr(UsuarioService, "autenticar", autenticar)

    def tentar(numero):
        with TestClient(app, client=(f"127.0.0.{numero + 1}", 50000)) as outro_cliente:
            return outro_cliente.post(
                "/auth/login", json={"email": "teste@example.com", "password": "incorreta"}
            ).status_code

    with ThreadPoolExecutor(max_workers=10) as executor:
        resultados = list(executor.map(tentar, range(10)))
    assert resultados.count(401) == 5
    assert resultados.count(429) == 5


@pytest.mark.parametrize("cookie", [None, "", "cookie-malformado"])
def test_validacao_sessao_ausente_ou_malformada(sessao_configurada, cookie):
    assert validar_sessao(cookie) is None


@pytest.mark.parametrize(
    ("remember", "idade", "expirada"),
    [
        (False, 28799, False),
        (False, 28800, True),
        (False, 28801, True),
        (True, 604799, False),
        (True, 604800, True),
        (True, 604801, True),
    ],
)
def test_validacao_sessao_respeita_prazo(sessao_configurada, monkeypatch, remember, idade, expirada):
    agora = 1_800_000_000
    with monkeypatch.context() as contexto:
        contexto.setattr("itsdangerous.timed.time.time", lambda: agora - idade)
        cookie = serializador_sessao().dumps(
            {"user_id": 42, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": remember}
        )
        contexto.setattr("itsdangerous.timed.time.time", lambda: agora)
        if expirada:
            assert validar_sessao(cookie) is None
        else:
            assert validar_sessao(cookie) == (42, IDENTIFICADOR_TESTE, TOKEN_TESTE)


@pytest.mark.parametrize("parte", ["conteudo", "assinatura"])
def test_validacao_sessao_recusa_adulteracao(sessao_configurada, parte):
    cookie = serializador_sessao().dumps(
        {"user_id": 42, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": False}
    )
    conteudo, assinatura = cookie.rsplit(".", 1)
    if parte == "conteudo":
        conteudo = ("A" if conteudo[0] != "A" else "B") + conteudo[1:]
    else:
        assinatura = ("A" if assinatura[0] != "A" else "B") + assinatura[1:]
    assert validar_sessao(conteudo + "." + assinatura) is None


@pytest.mark.parametrize(
    "dados",
    [
        {"user_id": True, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": False},
        {"user_id": 1, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": "false"},
        {"user_id": 1, "remember_me": False},
        {"user_id": 1, "identificador_sessao": "invalido", "token_sessao": TOKEN_TESTE, "remember_me": False},
        {"user_id": 1, "identificador_sessao": "g" * 32, "token_sessao": TOKEN_TESTE, "remember_me": False},
        {"user_id": 1, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": "g" * 64, "remember_me": False},
    ],
)
def test_validacao_sessao_recusa_conteudo_invalido(sessao_configurada, dados):
    cookie = serializador_sessao().dumps(dados)
    assert validar_sessao(cookie) is None


def test_troca_da_chave_invalida_sessao(sessao_configurada):
    cookie = serializador_sessao().dumps(
        {"user_id": 42, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": False}
    )
    sessao_configurada.session_secret_key = SecretStr("outra-chave-ficticia-exclusiva-de-testes-456")
    assert validar_sessao(cookie) is None


def test_usuario_atual_retorna_dados_publicos_atualizados(client_sessao, engine, usuario_autenticado):
    resposta = client_sessao.get("/users/me")
    assert resposta.status_code == 200
    assert resposta.headers["cache-control"] == "no-store"
    assert set(resposta.json()) == {"id", "nome_completo", "email", "tipo_perfil", "ativo", "data_cadastro"}
    assert resposta.json()["id"] == usuario_autenticado["id"]
    with Session(engine) as session:
        usuario = session.get(Usuario, usuario_autenticado["id"])
        assert usuario is not None
        usuario.nome_completo = "Nome atualizado"
        session.commit()
    resposta = client_sessao.get("/users/me")
    assert resposta.status_code == 200
    assert resposta.json()["nome_completo"] == "Nome atualizado"


def test_usuario_atual_isola_contas_e_ignora_id_fornecido(client_sessao, usuario_autenticado, cadastro):
    primeiro_cookie = client_sessao.cookies.get("fitbeat_session")
    assert primeiro_cookie is not None
    segundo_cadastro = {**cadastro, "email": "outra-conta@example.com"}
    segunda_resposta = client_sessao.post("/users", json=segundo_cadastro)
    assert segunda_resposta.status_code == 201
    segundo_id = segunda_resposta.json()["id"]
    assert client_sessao.post(
        "/auth/login",
        json={"email": segundo_cadastro["email"], "password": segundo_cadastro["senha"]},
    ).status_code == 204
    segundo_cookie = client_sessao.cookies.get("fitbeat_session")
    assert segundo_cookie is not None

    for cookie, esperado, email, outro in (
        (primeiro_cookie, usuario_autenticado["id"], usuario_autenticado["email"], segundo_id),
        (segundo_cookie, segundo_id, segunda_resposta.json()["email"], usuario_autenticado["id"]),
    ):
        resposta = client_sessao.request(
            "GET",
            "/users/me",
            params={"id": outro},
            json={"id": outro},
            headers={"Cookie": f"fitbeat_session={cookie}"},
        )
        assert resposta.status_code == 200
        assert resposta.json()["id"] == esperado
        assert resposta.json()["email"] == email
        assert set(resposta.json()) == {"id", "nome_completo", "email", "tipo_perfil", "ativo", "data_cadastro"}
        assert resposta.headers["cache-control"] == "no-store"


def test_cookie_antigo_nao_acessa_novo_usuario_com_mesmo_id(client_sessao, engine, usuario_autenticado, cadastro):
    usuario_id = usuario_autenticado["id"]
    with Session(engine) as session:
        usuario = session.get(Usuario, usuario_id)
        assert usuario is not None
        identificador_antigo = usuario.identificador_sessao
        session.delete(usuario)
        session.commit()

    novo_cadastro = {**cadastro, "email": "outra-conta@example.com"}
    if engine.dialect.name == "sqlite":
        resposta = client_sessao.post("/users", json=novo_cadastro)
        assert resposta.status_code == 201
        assert resposta.json()["id"] == usuario_id
    else:
        with Session(engine) as session:
            session.add(
                Usuario(
                    id=usuario_id,
                    nome_completo="Outra pessoa",
                    email=novo_cadastro["email"],
                    senha_hash=PasswordHash.recommended().hash(novo_cadastro["senha"]),
                )
            )
            session.commit()

    with Session(engine) as session:
        novo_usuario = session.get(Usuario, usuario_id)
        assert novo_usuario is not None
        assert novo_usuario.identificador_sessao != identificador_antigo
    assert client_sessao.get("/users/me").status_code == 401
    assert client_sessao.post(
        "/auth/login", json={"email": novo_cadastro["email"], "password": novo_cadastro["senha"]}
    ).status_code == 204
    resposta = client_sessao.get("/users/me")
    assert resposta.status_code == 200
    assert resposta.json()["email"] == novo_cadastro["email"]
    assert "identificador_sessao" not in resposta.json()


def test_migration_identificador_preserva_usuarios_no_sqlite(tmp_path):
    database_engine = create_engine(f"sqlite:///{tmp_path / 'migration.db'}")
    try:
        with database_engine.begin() as connection:
            connection.execute(text("CREATE TABLE unidade (id INTEGER PRIMARY KEY)"))
            connection.execute(text(
                "CREATE TABLE usuario (id INTEGER PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE, "
                "unidade_id INTEGER, CONSTRAINT fk_usuario_unidade_id FOREIGN KEY (unidade_id) REFERENCES unidade(id))"
            ))
            connection.execute(text("INSERT INTO unidade (id) VALUES (1)"))
            connection.execute(text(
                "INSERT INTO usuario (id, email, unidade_id) "
                "VALUES (1, 'primeiro@example.com', 1), (2, 'segundo@example.com', NULL)"
            ))
            with Operations.context(MigrationContext.configure(connection)):
                importlib.import_module("migrations.versions.0004_identificador_sessao_usuario").upgrade()

        with database_engine.connect() as connection:
            usuarios = connection.execute(
                text("SELECT id, email, unidade_id, identificador_sessao FROM usuario ORDER BY id")
            ).all()
        assert [(usuario.id, usuario.email, usuario.unidade_id) for usuario in usuarios] == [
            (1, "primeiro@example.com", 1),
            (2, "segundo@example.com", None),
        ]
        assert len({usuario.identificador_sessao for usuario in usuarios}) == 2
        assert all(len(usuario.identificador_sessao) == 32 for usuario in usuarios)
        assert not next(column for column in inspect(database_engine).get_columns("usuario")
                        if column["name"] == "identificador_sessao")["nullable"]
        assert inspect(database_engine).get_foreign_keys("usuario")[0]["referred_table"] == "unidade"
        with pytest.raises(IntegrityError):
            with database_engine.begin() as connection:
                connection.execute(
                    text("UPDATE usuario SET identificador_sessao = :identificador WHERE id = 2"),
                    {"identificador": usuarios[0].identificador_sessao},
                )
    finally:
        database_engine.dispose()


def test_cookie_anterior_a_migration_e_recusado(client_sessao, usuario_autenticado):
    cookie = serializador_sessao().dumps({
        "user_id": usuario_autenticado["id"],
        "identificador_sessao": IDENTIFICADOR_TESTE,
        "remember_me": False,
    })
    resposta = client_sessao.get("/users/me", headers={"Cookie": f"fitbeat_session={cookie}"})
    assert resposta.status_code == 401


def test_usuario_atual_retorna_perfil_existente(client_sessao, engine, usuario_autenticado, cadastro):
    with Session(engine) as session:
        usuario = session.get(Usuario, usuario_autenticado["id"])
        assert usuario is not None
        usuario.tipo_perfil = "administrador"
        session.commit()
    resposta_login = client_sessao.post(
        "/auth/login", json={"email": cadastro["email"], "password": cadastro["senha"]}
    )
    assert resposta_login.status_code == 204
    resposta = client_sessao.get("/users/me")
    assert resposta.status_code == 200
    assert resposta.json()["tipo_perfil"] == "administrador"


@pytest.mark.parametrize("situacao", ["ausente", "vazio", "malformado", "adulterado", "expirado", "conteudo"])
def test_usuario_atual_recusa_cookie_invalido(client_sessao, monkeypatch, situacao):
    def nao_consultar(*args):
        pytest.fail("Uma sessao invalida nao deve consultar o usuario.")

    monkeypatch.setattr(UsuarioRepository, "buscar_por_id", nao_consultar)
    cookie = serializador_sessao().dumps(
        {"user_id": 1, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": False}
    )
    if situacao == "ausente":
        resposta = client_sessao.get("/users/me")
    else:
        if situacao == "vazio":
            cookie = ""
        elif situacao == "malformado":
            cookie = "cookie-malformado"
        elif situacao == "adulterado":
            conteudo, assinatura = cookie.rsplit(".", 1)
            assinatura = ("A" if assinatura[0] != "A" else "B") + assinatura[1:]
            cookie = conteudo + "." + assinatura
        elif situacao == "expirado":
            agora = int(time.time())
            with monkeypatch.context() as contexto:
                contexto.setattr("itsdangerous.timed.time.time", lambda: agora - 8 * 60 * 60 - 1)
                cookie = serializador_sessao().dumps(
                    {"user_id": 1, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": False}
                )
        else:
            cookie = serializador_sessao().dumps(
                {"user_id": True, "identificador_sessao": IDENTIFICADOR_TESTE, "token_sessao": TOKEN_TESTE, "remember_me": False}
            )
        resposta = client_sessao.get("/users/me", headers={"Cookie": f"fitbeat_session={cookie}"})
    assert resposta.status_code == 401
    assert resposta.json() == {"detail": "Sessao invalida."}


@pytest.mark.parametrize("alteracao", ["excluido", "inativo"])
def test_usuario_atual_recusa_usuario_removido_ou_inativo(client_sessao, engine, usuario_autenticado, alteracao):
    with Session(engine) as session:
        usuario = session.get(Usuario, usuario_autenticado["id"])
        assert usuario is not None
        if alteracao == "excluido":
            session.delete(usuario)
        else:
            usuario.ativo = False
        session.commit()
    resposta = client_sessao.get("/users/me")
    assert resposta.status_code == 401
    assert resposta.json() == {"detail": "Sessao invalida."}


@pytest.mark.parametrize("chave", [None, "curta"])
def test_usuario_atual_recusa_chave_invalida_com_cookie(client_sessao, sessao_configurada, chave):
    cookie = serializador_sessao().dumps(
        {"user_id": 1, "identificador_sessao": IDENTIFICADOR_TESTE, "remember_me": False}
    )
    sessao_configurada.session_secret_key = SecretStr(chave) if chave is not None else None
    resposta = client_sessao.get("/users/me", headers={"Cookie": f"fitbeat_session={cookie}"})
    assert resposta.status_code == 503
    assert resposta.json() == {"detail": "Sessao indisponivel."}


def test_usuario_atual_sem_cookie_nao_exige_chave(client_sessao, sessao_configurada):
    sessao_configurada.session_secret_key = None

    def nao_acessar_banco():
        pytest.fail("A ausencia de cookie nao deve acessar o banco.")

    app.dependency_overrides[get_session] = nao_acessar_banco
    resposta = client_sessao.get("/users/me")
    assert resposta.status_code == 401
    assert resposta.json() == {"detail": "Sessao invalida."}


def test_usuario_atual_retorna_503_em_falha_de_banco(client_sessao, usuario_autenticado, monkeypatch):
    def falhar_busca(self, *args):
        raise OperationalError("SELECT", {}, Exception("Falha de conexao"))

    monkeypatch.setattr(UsuarioRepository, "buscar_sessao", falhar_busca)
    resposta = client_sessao.get("/users/me")
    assert resposta.status_code == 503
    assert resposta.json() == {"detail": "Banco de dados indisponivel."}


def test_logout_revoga_copia_sem_afetar_outra_sessao(client_sessao, engine, usuario_autenticado, cadastro):
    primeiro = client_sessao.cookies.get("fitbeat_session")
    assert primeiro is not None
    assert client_sessao.post(
        "/auth/login", json={"email": cadastro["email"], "password": cadastro["senha"], "rememberMe": True}
    ).status_code == 204
    segundo = client_sessao.cookies.get("fitbeat_session")
    assert segundo is not None and segundo != primeiro
    primeiro_dados = serializador_sessao().loads(primeiro)
    segundo_dados = serializador_sessao().loads(segundo)
    assert primeiro_dados["token_sessao"] != segundo_dados["token_sessao"]
    with Session(engine) as session:
        assert len(session.scalars(select(SessaoUsuario)).all()) == 2

    resposta = client_sessao.post(
        "/auth/logout", headers={"Cookie": f"fitbeat_session={primeiro}", "X-CSRF-Protection": "1"}
    )
    assert resposta.status_code == 204
    assert resposta.content == b""
    cookie = SimpleCookie()
    cookie.load(resposta.headers["set-cookie"])
    morsel = cookie["fitbeat_session"]
    assert morsel["max-age"] == "0"
    assert morsel["expires"]
    assert morsel["httponly"] and not morsel["secure"]
    assert morsel["path"] == "/" and morsel["samesite"].lower() == "lax"
    assert client_sessao.get("/users/me", headers={"Cookie": f"fitbeat_session={primeiro}"}).status_code == 401
    assert client_sessao.get("/users/me", headers={"Cookie": f"fitbeat_session={segundo}"}).status_code == 200
    assert client_sessao.post(
        "/auth/logout", headers={"Cookie": f"fitbeat_session={primeiro}", "X-CSRF-Protection": "1"}
    ).status_code == 204
    assert client_sessao.get("/users/me", headers={"Cookie": f"fitbeat_session={segundo}"}).status_code == 200
    with Session(engine) as session:
        sessoes = session.scalars(select(SessaoUsuario)).all()
        assert len(sessoes) == 1
        assert sessoes[0].identificador_hash == hashlib.sha256(segundo_dados["token_sessao"].encode("ascii")).hexdigest()


def test_logout_recusa_csrf_de_outro_subdominio(client_sessao, usuario_autenticado):
    preflight = client_sessao.options(
        "/auth/logout",
        headers={
            "Origin": "https://outra.example.com",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "x-csrf-protection",
        },
    )
    assert "access-control-allow-origin" not in preflight.headers
    for headers in (
        {"Origin": "https://outra.example.com"},
        {"Origin": "https://outra.example.com", "X-CSRF-Protection": "invalido"},
    ):
        resposta = client_sessao.post("/auth/logout", headers=headers)
        assert resposta.status_code == 403
        assert "set-cookie" not in resposta.headers
        assert client_sessao.get("/users/me").status_code == 200
    assert client_sessao.post("/auth/logout", headers={"X-CSRF-Protection": "1"}).status_code == 204
    assert client_sessao.get("/users/me").status_code == 401


@pytest.mark.parametrize("cookie", [None, "", "cookie-invalido"])
def test_logout_sem_cookie_ou_invalido_nao_acessa_banco(client_sessao, monkeypatch, cookie):
    def nao_acessar_banco():
        pytest.fail("Logout sem sessao valida nao deve acessar o banco.")

    monkeypatch.setattr("app.main.get_engine", nao_acessar_banco)
    headers = {"X-CSRF-Protection": "1"}
    if cookie is not None:
        headers["Cookie"] = f"fitbeat_session={cookie}"
    resposta = client_sessao.post("/auth/logout", headers=headers)
    assert resposta.status_code == 204
    morsel = SimpleCookie()
    morsel.load(resposta.headers["set-cookie"])
    assert morsel["fitbeat_session"]["max-age"] == "0"


@pytest.mark.parametrize("cookie", [None, ""])
def test_logout_sem_cookie_ou_vazio_nao_exige_chave(client_sessao, sessao_configurada, monkeypatch, cookie):
    sessao_configurada.session_secret_key = None

    def nao_acessar(*args):
        pytest.fail("Logout sem cookie nao deve validar sessao ou acessar o banco.")

    monkeypatch.setattr("app.main.validar_sessao", nao_acessar)
    monkeypatch.setattr("app.main.get_engine", nao_acessar)
    headers = {"X-CSRF-Protection": "1"}
    if cookie is not None:
        headers["Cookie"] = f"fitbeat_session={cookie}"
    resposta = client_sessao.post("/auth/logout", headers=headers)
    assert resposta.status_code == 204
    morsel = SimpleCookie()
    morsel.load(resposta.headers["set-cookie"])
    assert morsel["fitbeat_session"]["max-age"] == "0"


def test_logout_com_cookie_e_chave_invalida_nao_confirma_revogacao(client_sessao, usuario_autenticado, sessao_configurada):
    sessao_configurada.session_secret_key = None
    resposta = client_sessao.post("/auth/logout", headers={"X-CSRF-Protection": "1"})
    assert resposta.status_code == 503
    assert "set-cookie" not in resposta.headers
    client_sessao.cookies.clear()
    assert client_sessao.post("/auth/logout", headers={"X-CSRF-Protection": "1"}).status_code == 204


def test_logout_preserva_atributo_secure(client_sessao, sessao_configurada):
    sessao_configurada.session_cookie_secure = True
    resposta = client_sessao.post("/auth/logout", headers={"X-CSRF-Protection": "1"})
    cookie = SimpleCookie()
    cookie.load(resposta.headers["set-cookie"])
    assert resposta.status_code == 204
    assert cookie["fitbeat_session"]["secure"]


def test_logout_falha_de_banco_nao_confirma_revogacao(client_sessao, usuario_autenticado, monkeypatch):
    def falhar_commit(self):
        raise OperationalError("COMMIT", {}, Exception("Falha de conexao"))

    with monkeypatch.context() as contexto:
        contexto.setattr(Session, "commit", falhar_commit)
        resposta = client_sessao.post("/auth/logout", headers={"X-CSRF-Protection": "1"})
        assert resposta.status_code == 503
        assert "set-cookie" not in resposta.headers
    assert client_sessao.get("/users/me").status_code == 200


def test_indices_sessao_no_modelo_sao_usados_no_sqlite(engine):
    if engine.dialect.name != "sqlite":
        pytest.skip("Plano especifico de SQLite.")
    with engine.connect() as connection:
        expiracao = connection.execute(
            text("EXPLAIN QUERY PLAN DELETE FROM sessao_usuario WHERE expira_em <= :instante"),
            {"instante": "2026-01-01"},
        ).all()
        usuario = connection.execute(
            text("EXPLAIN QUERY PLAN SELECT 1 FROM sessao_usuario WHERE usuario_id = :usuario_id"),
            {"usuario_id": 1},
        ).all()
    assert any("ix_sessao_usuario_expira_em" in linha[3] for linha in expiracao)
    assert any("ix_sessao_usuario_usuario_id" in linha[3] for linha in usuario)


def test_migration_indices_sessao_preserva_registros_no_sqlite(tmp_path):
    database_engine = create_engine(f"sqlite:///{tmp_path / 'indices.db'}")
    migration = importlib.import_module("migrations.versions.0006_index_sessao_usuario")
    try:
        with database_engine.begin() as connection:
            connection.execute(text(
                "CREATE TABLE sessao_usuario (identificador_hash VARCHAR(64) PRIMARY KEY, "
                "usuario_id INTEGER NOT NULL, expira_em DATETIME NOT NULL)"
            ))
            connection.execute(text(
                "INSERT INTO sessao_usuario VALUES ('hash-ficticio', 1, '2026-01-01')"
            ))
            with Operations.context(MigrationContext.configure(connection)):
                migration.upgrade()
        indices = {indice["name"] for indice in inspect(database_engine).get_indexes("sessao_usuario")}
        assert {"ix_sessao_usuario_expira_em", "ix_sessao_usuario_usuario_id"} <= indices
        with database_engine.begin() as connection:
            assert connection.scalar(text("SELECT count(*) FROM sessao_usuario")) == 1
            with Operations.context(MigrationContext.configure(connection)):
                migration.downgrade()
        indices = {indice["name"] for indice in inspect(database_engine).get_indexes("sessao_usuario")}
        assert "ix_sessao_usuario_expira_em" not in indices
        assert "ix_sessao_usuario_usuario_id" not in indices
        with database_engine.connect() as connection:
            assert connection.scalar(text("SELECT count(*) FROM sessao_usuario")) == 1
    finally:
        database_engine.dispose()


def test_login_falha_ao_persistir_sessao_nao_emite_cookie(client_sessao, engine, cadastro, monkeypatch):
    assert client_sessao.post("/users", json=cadastro).status_code == 201
    commit = Session.commit
    chamadas = 0

    def falhar_commit_sessao(self):
        nonlocal chamadas
        chamadas += 1
        if chamadas == 2:
            raise OperationalError("COMMIT", {}, Exception("Falha de conexao"))
        return commit(self)

    with monkeypatch.context() as contexto:
        contexto.setattr(Session, "commit", falhar_commit_sessao)
        resposta = client_sessao.post("/auth/login", json={"email": cadastro["email"], "password": cadastro["senha"]})
    assert resposta.status_code == 503
    assert "set-cookie" not in resposta.headers
    with Session(engine) as session:
        assert session.scalars(select(SessaoUsuario)).all() == []


@pytest.mark.parametrize("alteracao", ["ausente", "expirada"])
def test_usuario_atual_recusa_sessao_sem_registro_valido(client_sessao, engine, usuario_autenticado, alteracao):
    with Session(engine) as session:
        sessao = session.scalar(select(SessaoUsuario))
        assert sessao is not None
        if alteracao == "ausente":
            session.delete(sessao)
        else:
            sessao.expira_em = datetime.now(timezone.utc) - timedelta(seconds=1)
        session.commit()
    assert client_sessao.get("/users/me").status_code == 401


def test_login_remove_sessoes_expiradas(client_sessao, engine, usuario_autenticado, cadastro):
    primeiro = client_sessao.cookies.get("fitbeat_session")
    with Session(engine) as session:
        sessao = session.scalar(select(SessaoUsuario))
        assert sessao is not None
        sessao.expira_em = datetime.now(timezone.utc) - timedelta(seconds=1)
        session.commit()
    assert client_sessao.post(
        "/auth/login", json={"email": cadastro["email"], "password": cadastro["senha"]}
    ).status_code == 204
    with Session(engine) as session:
        assert len(session.scalars(select(SessaoUsuario)).all()) == 1
    assert client_sessao.get("/users/me", headers={"Cookie": f"fitbeat_session={primeiro}"}).status_code == 401
    assert client_sessao.get("/users/me").status_code == 200


def test_exclusao_de_usuario_remove_sessoes(client_sessao, engine, usuario_autenticado):
    with engine.begin() as connection:
        connection.execute(text("DELETE FROM usuario WHERE id = :id"), {"id": usuario_autenticado["id"]})
    with Session(engine) as session:
        assert session.scalars(select(SessaoUsuario)).all() == []
    assert client_sessao.get("/users/me").status_code == 401


def test_configuracao_sqlite_ativa_chaves_estrangeiras(monkeypatch, tmp_path):
    settings = Settings(_env_file=None, database_url=f"sqlite:///{tmp_path / 'chaves.db'}")
    monkeypatch.setattr("app.database.get_settings", lambda: settings)
    get_engine.cache_clear()
    try:
        database_engine = get_engine()
        with database_engine.connect() as connection:
            assert connection.scalar(text("PRAGMA foreign_keys")) == 1
    finally:
        get_engine().dispose()
        get_engine.cache_clear()