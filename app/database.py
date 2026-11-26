from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session


class Settings(BaseSettings):
    database_url: SecretStr | None = None
    session_secret_key: SecretStr | None = None
    session_cookie_secure: bool = True
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parent.parent / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


class Base(DeclarativeBase):
    pass


@lru_cache
def get_settings() -> Settings:
    return Settings()


@lru_cache
def get_engine():
    database_url = get_settings().database_url
    if database_url is None:
        raise HTTPException(status_code=503, detail="Banco de dados nao configurado.")
    engine = create_engine(database_url.get_secret_value(), pool_pre_ping=True)
    if engine.dialect.name == "sqlite":
        @event.listens_for(engine, "connect")
        def ativar_chaves_estrangeiras(connection, connection_record):
            cursor = connection.cursor()
            try:
                cursor.execute("PRAGMA foreign_keys=ON")
            finally:
                cursor.close()
    return engine


def get_session():
    with Session(get_engine()) as session:
        yield session