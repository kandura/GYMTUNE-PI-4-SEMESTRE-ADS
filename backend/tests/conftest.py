import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("GYMTUNE_DB", str(tmp_path / "t.db"))
    pg = os.environ.get("TEST_DATABASE_URL")  # opcional: roda a suíte inteira no PostgreSQL
    if pg:
        import psycopg

        monkeypatch.setenv("DATABASE_URL", pg)
        with psycopg.connect(pg, autocommit=True) as c:
            c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
    else:  # sem PostgreSQL de teste: roda a suíte no SQLite (mais rápido, não precisa de nada instalado)
        monkeypatch.setenv("GYMTUNE_SQLITE", "1")
    from fastapi.testclient import TestClient

    from app import main

    main.reset_connection()
    with TestClient(main.app) as c:
        yield c
    main.reset_connection()


def login(client, email="marina@gymtune.app", senha="senha12345"):
    r = client.post("/api/auth/login", json={"email": email, "senha": senha})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


@pytest.fixture()
def auth(client):
    return login(client)
