import logging
from datetime import datetime
from typing import Annotated
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError
from sqlalchemy import BigInteger, Column, DateTime, Float, ForeignKey, Index, Integer, String, Table, UniqueConstraint, delete, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.database import Base

logger = logging.getLogger(__name__)

tentativa_login = Table(
    "tentativa_login",
    Base.metadata,
    Column("id", BigInteger().with_variant(Integer(), "sqlite"), primary_key=True),
    Column("conta_hash", String(64), nullable=False),
    Column("origem_hash", String(64), nullable=False),
    Column("instante", Float, nullable=False),
    Index("ix_tentativa_login_conta_instante", "conta_hash", "instante"),
    Index("ix_tentativa_login_origem_instante", "origem_hash", "instante"),
    Index("ix_tentativa_login_instante", "instante"),
)


class Unidade(Base):
    __tablename__ = "unidade"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(150))


class Usuario(Base):
    __tablename__ = "usuario"
    __table_args__ = (
        UniqueConstraint("email", name="uq_usuario_email"),
        UniqueConstraint("identificador_sessao", name="uq_usuario_identificador_sessao"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nome_completo: Mapped[str] = mapped_column(String(150))
    email: Mapped[str] = mapped_column(String(254))
    senha_hash: Mapped[str] = mapped_column(String(255))
    tipo_perfil: Mapped[str] = mapped_column(String(30), server_default="aluno")
    ativo: Mapped[bool] = mapped_column(server_default="true")
    data_cadastro: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    unidade_id: Mapped[int | None] = mapped_column(ForeignKey("unidade.id", name="fk_usuario_unidade_id"))
    identificador_sessao: Mapped[str] = mapped_column(String(32), default=lambda: uuid4().hex)


class SessaoUsuario(Base):
    __tablename__ = "sessao_usuario"

    identificador_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuario.id", ondelete="CASCADE"), nullable=False, index=True)
    expira_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)


class UsuarioCadastro(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nome_completo: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]
    email: EmailStr = Field(max_length=254)
    senha: str = Field(min_length=12, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def normalizar_email(cls, value: object) -> object:
        return value.strip().casefold() if isinstance(value, str) else value


class UsuarioLogin(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr = Field(max_length=254)
    password: str = Field(max_length=128)
    rememberMe: bool = False

    @field_validator("email", mode="before")
    @classmethod
    def normalizar_email(cls, value: object) -> object:
        return UsuarioCadastro.normalizar_email(value)


class UsuarioResposta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome_completo: str
    email: EmailStr
    tipo_perfil: str
    ativo: bool
    data_cadastro: datetime


class EmailJaCadastradoError(Exception):
    pass


class UnidadeDemonstracaoError(Exception):
    pass


class CredenciaisInvalidasError(Exception):
    pass


class UsuarioRepository:
    def __init__(self, session: Session):
        self.session = session

    def buscar_por_email(self, email: str) -> Usuario | None:
        return self.session.scalar(select(Usuario).where(Usuario.email == email))

    def buscar_por_id(self, usuario_id: int) -> Usuario | None:
        return self.session.get(Usuario, usuario_id)

    def buscar_sessao(self, identificador_hash: str, usuario_id: int, agora: datetime) -> SessaoUsuario | None:
        return self.session.scalar(
            select(SessaoUsuario).where(
                SessaoUsuario.identificador_hash == identificador_hash,
                SessaoUsuario.usuario_id == usuario_id,
                SessaoUsuario.expira_em > agora,
            )
        )

    def criar_sessao(self, identificador_hash: str, usuario_id: int, expira_em: datetime, agora: datetime) -> None:
        self.session.execute(delete(SessaoUsuario).where(SessaoUsuario.expira_em <= agora))
        self.session.add(SessaoUsuario(identificador_hash=identificador_hash, usuario_id=usuario_id, expira_em=expira_em))
        self.session.commit()

    def revogar_sessao(self, identificador_hash: str, usuario_id: int) -> None:
        self.session.execute(
            delete(SessaoUsuario).where(
                SessaoUsuario.identificador_hash == identificador_hash,
                SessaoUsuario.usuario_id == usuario_id,
            )
        )
        self.session.commit()

    def buscar_unidade_demonstracao(self) -> Unidade:
        unidades = self.session.scalars(
            select(Unidade).where(Unidade.nome == "Unidade de demonstração").limit(2)
        ).all()
        if not unidades:
            raise UnidadeDemonstracaoError("Unidade de demonstracao ausente.")
        if len(unidades) > 1:
            raise UnidadeDemonstracaoError("Unidade de demonstracao duplicada.")
        return unidades[0]

    def salvar(self, usuario: Usuario) -> Usuario:
        self.session.add(usuario)
        self.session.commit()
        self.session.refresh(usuario)
        return usuario

    def rollback(self) -> None:
        self.session.rollback()


class UsuarioService:
    def __init__(self, repository: UsuarioRepository, password_hash: PasswordHash):
        self.repository = repository
        self.password_hash = password_hash

    def autenticar(self, login: UsuarioLogin, hash_ficticio: str) -> Usuario:
        usuario = self.repository.buscar_por_email(str(login.email))
        senha_hash = usuario.senha_hash if usuario is not None else hash_ficticio
        try:
            senha_valida = self.password_hash.verify(login.password, senha_hash)
        except UnknownHashError:
            logger.error("Hash de senha armazenado com formato invalido.")
            self.password_hash.verify(login.password, hash_ficticio)
            senha_valida = False
        if usuario is None or not senha_valida or not usuario.ativo:
            raise CredenciaisInvalidasError()
        return usuario

    def cadastrar(self, cadastro: UsuarioCadastro) -> Usuario:
        email = str(cadastro.email)
        dialect = self.repository.session.get_bind().dialect.name
        if dialect == "postgresql":
            self.repository.session.execute(text("LOCK TABLE unidade IN SHARE MODE"))
        elif dialect == "sqlite":
            self.repository.session.execute(text("BEGIN IMMEDIATE"))
        else:
            raise RuntimeError("Banco de dados sem suporte para bloqueio de unidade.")
        if self.repository.buscar_por_email(email) is not None:
            raise EmailJaCadastradoError()

        unidade = self.repository.buscar_unidade_demonstracao()
        usuario = Usuario(
            nome_completo=cadastro.nome_completo,
            email=email,
            senha_hash=self.password_hash.hash(cadastro.senha),
            tipo_perfil="aluno",
            ativo=True,
            unidade_id=unidade.id,
        )
        try:
            return self.repository.salvar(usuario)
        except IntegrityError:
            self.repository.rollback()
            if self.repository.buscar_por_email(email) is not None:
                raise EmailJaCadastradoError() from None
            raise