import hashlib
import hmac
import ipaddress
import logging
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from itsdangerous import BadData, URLSafeTimedSerializer
from pwdlib import PasswordHash
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_engine, get_session, get_settings
from app.users import (
    CredenciaisInvalidasError,
    EmailJaCadastradoError,
    UnidadeDemonstracaoError,
    UsuarioCadastro,
    UsuarioLogin,
    UsuarioRepository,
    UsuarioResposta,
    UsuarioService,
    tentativa_login,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        engine = get_engine()
    except (HTTPException, SQLAlchemyError, ValueError, ImportError):
        raise RuntimeError("DATABASE_URL ausente ou invalida.") from None
    if engine.url.get_backend_name() == "postgresql" and (not engine.url.host or not engine.url.database):
        raise RuntimeError("DATABASE_URL ausente ou invalida.")
    yield


app = FastAPI(title="Fit & Beat API", version="0.1.0", lifespan=lifespan)
password_hash = PasswordHash.recommended()
hash_ficticio = password_hash.hash("senha-ficticia-para-verificacao")
SESSAO_OITO_HORAS = 8 * 60 * 60
SESSAO_SETE_DIAS = 7 * 24 * 60 * 60


def limitar_corpo_login(app):
    async def middleware(scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] != "/auth/login":
            await app(scope, receive, send)
            return
        corpo = bytearray()
        while True:
            mensagem = await receive()
            if mensagem["type"] == "http.disconnect":
                return
            bloco = mensagem.get("body", b"")
            if len(corpo) + len(bloco) > 16 * 1024:
                await JSONResponse(status_code=413, content={"detail": "Requisicao muito grande."})(scope, receive, send)
                return
            corpo.extend(bloco)
            if not mensagem.get("more_body", False):
                break
        enviado = False

        async def receber():
            nonlocal enviado
            if not enviado:
                enviado = True
                return {"type": "http.request", "body": bytes(corpo), "more_body": False}
            return await receive()

        await app(scope, receber, send)

    return middleware


app.add_middleware(limitar_corpo_login)


def serializador_sessao() -> URLSafeTimedSerializer:
    chave = get_settings().session_secret_key
    if chave is None or len(chave.get_secret_value().strip()) < 32:
        raise RuntimeError("Chave de sessao ausente ou invalida.")
    return URLSafeTimedSerializer(
        chave.get_secret_value(),
        salt="fitbeat-session",
        signer_kwargs={"digest_method": hashlib.sha256},
    )


def validar_sessao(cookie: str | None) -> tuple[int, str, str] | None:
    serializador = serializador_sessao()
    if not isinstance(cookie, str) or not cookie:
        return None
    try:
        dados = serializador.loads(cookie, max_age=SESSAO_SETE_DIAS - 1)
        if (
            not isinstance(dados, dict)
            or set(dados) != {"user_id", "identificador_sessao", "token_sessao", "remember_me"}
            or type(dados["user_id"]) is not int
            or dados["user_id"] <= 0
            or not isinstance(dados["identificador_sessao"], str)
            or len(dados["identificador_sessao"]) != 32
            or any(caractere not in "0123456789abcdef" for caractere in dados["identificador_sessao"])
            or not isinstance(dados["token_sessao"], str)
            or len(dados["token_sessao"]) != 64
            or any(caractere not in "0123456789abcdef" for caractere in dados["token_sessao"])
            or type(dados["remember_me"]) is not bool
        ):
            return None
        if not dados["remember_me"]:
            serializador.loads(cookie, max_age=SESSAO_OITO_HORAS - 1)
    except (BadData, UnicodeError):
        return None
    return dados["user_id"], dados["identificador_sessao"], dados["token_sessao"]


@app.get("/", response_class=FileResponse, include_in_schema=False)
def pagina_cadastro():
    return FileResponse(Path(__file__).resolve().parent / "static" / "index.html")


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, error: RequestValidationError):
    details = [
        {"loc": list(item["loc"]), "msg": item["msg"], "type": item["type"]}
        for item in error.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": details})


@app.exception_handler(SQLAlchemyError)
async def database_error_handler(request: Request, error: SQLAlchemyError):
    return JSONResponse(status_code=503, content={"detail": "Banco de dados indisponivel."})


@app.get("/health", tags=["Sistema"])
def health():
    return {"status": "ok"}


def get_usuario_service(session: Annotated[Session, Depends(get_session)]) -> UsuarioService:
    return UsuarioService(UsuarioRepository(session), password_hash)


def identificar_usuario(request: Request) -> tuple[int, str, str]:
    cookie = request.cookies.get("fitbeat_session")
    if cookie is None:
        raise HTTPException(status_code=401, detail="Sessao invalida.")
    try:
        sessao = validar_sessao(cookie)
    except RuntimeError as error:
        logger.error("%s", error)
        raise HTTPException(status_code=503, detail="Sessao indisponivel.") from None
    if sessao is None:
        raise HTTPException(status_code=401, detail="Sessao invalida.")
    return sessao


@app.get("/users/me", response_model=UsuarioResposta)
def usuario_atual(
    response: Response,
    sessao: Annotated[tuple[int, str, str], Depends(identificar_usuario)],
    session: Annotated[Session, Depends(get_session)],
):
    usuario_id, identificador_sessao, token_sessao = sessao
    repository = UsuarioRepository(session)
    token_hash = hashlib.sha256(token_sessao.encode("ascii")).hexdigest()
    if repository.buscar_sessao(token_hash, usuario_id, datetime.now(timezone.utc)) is None:
        raise HTTPException(status_code=401, detail="Sessao invalida.")
    usuario = repository.buscar_por_id(usuario_id)
    if usuario is None or not usuario.ativo or not hmac.compare_digest(usuario.identificador_sessao, identificador_sessao):
        raise HTTPException(status_code=401, detail="Sessao invalida.")
    response.headers["Cache-Control"] = "no-store"
    return usuario


@app.post("/auth/login", status_code=204)
def login(
    dados: UsuarioLogin,
    request: Request,
    service: Annotated[UsuarioService, Depends(get_usuario_service)],
):
    try:
        serializador = serializador_sessao()
    except RuntimeError as error:
        logger.error("%s", error)
        raise HTTPException(status_code=503, detail="Sessao indisponivel.") from None
    if request.client is None or not request.client.host:
        raise HTTPException(status_code=503, detail="Origem indisponivel.")
    try:
        endereco = ipaddress.ip_address(request.client.host)
    except ValueError:
        raise HTTPException(status_code=503, detail="Origem indisponivel.") from None
    if isinstance(endereco, ipaddress.IPv6Address) and endereco.ipv4_mapped:
        endereco = endereco.ipv4_mapped
    chave = serializador.secret_key
    conta_hash = hmac.new(chave, ("conta:" + str(dados.email)).encode("utf-8"), hashlib.sha256).hexdigest()
    origem_hash = hmac.new(chave, ("origem:" + str(endereco)).encode("utf-8"), hashlib.sha256).hexdigest()
    session = service.repository.session
    dialect = session.get_bind().dialect.name
    if dialect == "postgresql":
        session.execute(text("SELECT pg_advisory_xact_lock(586273941782676821)"))
        instante = float(session.scalar(text("SELECT extract(epoch from clock_timestamp())")))
    elif dialect == "sqlite":
        session.execute(text("BEGIN IMMEDIATE"))
        instante = session.scalar(text("SELECT (julianday('now') - 2440587.5) * 86400.0"))
    else:
        raise RuntimeError("Banco de dados sem suporte para limite de login.")
    session.execute(delete(tentativa_login).where(tentativa_login.c.instante <= instante - 900))
    conta = session.scalar(select(func.count()).select_from(tentativa_login).where(tentativa_login.c.conta_hash == conta_hash))
    origem = session.scalar(select(func.count()).select_from(tentativa_login).where(tentativa_login.c.origem_hash == origem_hash))
    bloqueado = conta >= 5 or origem >= 30
    if not bloqueado:
        session.execute(
            tentativa_login.insert().values(conta_hash=conta_hash, origem_hash=origem_hash, instante=instante)
        )
    session.commit()
    if bloqueado:
        raise HTTPException(status_code=429, detail="Muitas tentativas de login.")
    try:
        usuario = service.autenticar(dados, hash_ficticio)
    except CredenciaisInvalidasError:
        raise HTTPException(status_code=401, detail="Email ou senha invalidos.") from None
    token_sessao = secrets.token_hex(32)
    token_hash = hashlib.sha256(token_sessao.encode("ascii")).hexdigest()
    agora = datetime.now(timezone.utc)
    prazo = SESSAO_SETE_DIAS if dados.rememberMe else SESSAO_OITO_HORAS
    usuario_id = usuario.id
    identificador_sessao = usuario.identificador_sessao
    service.repository.criar_sessao(token_hash, usuario_id, agora + timedelta(seconds=prazo), agora)
    cookie = serializador.dumps(
        {
            "user_id": usuario_id,
            "identificador_sessao": identificador_sessao,
            "token_sessao": token_sessao,
            "remember_me": dados.rememberMe,
        }
    )
    resposta = Response(status_code=204)
    resposta.set_cookie(
        key="fitbeat_session",
        value=cookie,
        max_age=SESSAO_SETE_DIAS if dados.rememberMe else None,
        path="/",
        secure=get_settings().session_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return resposta


@app.post("/auth/logout", status_code=204)
def logout(request: Request):
    if request.headers.get("X-CSRF-Protection") != "1":
        raise HTTPException(status_code=403, detail="Protecao CSRF obrigatoria.")
    cookie = request.cookies.get("fitbeat_session")
    if cookie:
        try:
            sessao = validar_sessao(cookie)
        except RuntimeError as error:
            logger.error("%s", error)
            raise HTTPException(status_code=503, detail="Sessao indisponivel.") from None
        if sessao is not None:
            usuario_id, _, token_sessao = sessao
            token_hash = hashlib.sha256(token_sessao.encode("ascii")).hexdigest()
            with Session(get_engine()) as session:
                UsuarioRepository(session).revogar_sessao(token_hash, usuario_id)

    resposta = Response(status_code=204)
    resposta.delete_cookie(
        key="fitbeat_session",
        path="/",
        secure=get_settings().session_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return resposta


@app.post("/users", response_model=UsuarioResposta, status_code=201, tags=["Usuarios"])
def cadastrar_usuario(
    cadastro: UsuarioCadastro,
    service: Annotated[UsuarioService, Depends(get_usuario_service)],
):
    try:
        return service.cadastrar(cadastro)
    except EmailJaCadastradoError:
        raise HTTPException(status_code=409, detail="Email ja cadastrado.") from None
    except UnidadeDemonstracaoError as error:
        logger.error("%s", error)
        raise HTTPException(status_code=503, detail="Unidade de demonstracao indisponivel.") from None