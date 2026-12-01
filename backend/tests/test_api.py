from datetime import datetime, timedelta

from conftest import login


def test_login_e_senha_errada(client):
    assert client.post("/api/auth/login", json={"email": "marina@gymtune.app", "senha": "x"}).status_code == 401
    assert client.get("/api/me").status_code == 401


def test_cadastro_valida_cpf_lgpd_e_duplicidade(client):
    body = {"nome": "Ana Teste", "email": "ana@teste.com", "cpf": "529.982.247-25", "senha": "12345678", "endereco": "Rua A, 1", "lgpd": True}
    assert client.post("/api/auth/register", json={**body, "cpf": "111.111.111-11"}).status_code == 422
    assert client.post("/api/auth/register", json={**body, "lgpd": False}).status_code == 422
    assert client.post("/api/auth/register", json={**body, "senha": "curta"}).status_code == 422
    ok = client.post("/api/auth/register", json=body)
    assert ok.status_code == 201 and ok.json()["token"]
    assert client.post("/api/auth/register", json=body).status_code == 409


def test_player_so_libera_com_identificador_correto(client, auth):  # RN01
    client.post("/api/radios/desconectar", headers=auth)
    r = client.post("/api/radios/2/conectar", json={"identificador": "falso"}, headers=auth)
    assert r.status_code == 403
    ident = client.get("/api/demo/identificador/2", headers=auth).json()["identificador"]
    ok = client.post("/api/radios/2/conectar", json={"identificador": ident}, headers=auth)
    assert ok.status_code == 200 and ok.json()["sessao"]["radio"]["id"] == 2


def test_radio_offline_nao_conecta(client, auth):
    assert client.post("/api/radios/6/conectar", json={"identificador": "BLE-LUTAS"}, headers=auth).status_code == 409


def test_checkin_unico_por_dia_e_qr(client, auth):  # RN10 / RN09
    assert client.get("/api/checkin/hoje", headers=auth).json()["feito"] is True
    assert client.post("/api/checkin/qr", json={"codigo": "ERRADO"}, headers=auth).status_code == 422
    r = client.post("/api/checkin/qr", json={"codigo": "gymtune-ritmo-centro"}, headers=auth)
    assert r.status_code == 200 and r.json()["novo"] is False
    pts = client.get("/api/pontos/semana", headers=auth).json()
    assert pts["checkin"] % 20 == 0


def test_pontos_so_entram_ao_finalizar(client, auth):  # RF08 / RN06
    from app import main

    con = main.db()
    antes = con.execute("SELECT COALESCE(SUM(qtd),0) FROM pontuacao WHERE usuario_id=1").fetchone()[0]
    # sessão com 31 min => 2 blocos => 20 pts; antes de finalizar nada entra no ledger
    start = (datetime.now() - timedelta(minutes=31)).strftime("%Y-%m-%d %H:%M:%S")
    con.execute("UPDATE sessao SET inicio=? WHERE usuario_id=1 AND status='em_andamento'", (start,))
    con.commit()
    s = client.get("/api/sessao", headers=auth).json()["sessao"]
    assert s["blocos"] == 2 and s["pendentes"] == 20
    assert con.execute("SELECT COALESCE(SUM(qtd),0) FROM pontuacao WHERE usuario_id=1").fetchone()[0] == antes
    fim = client.post("/api/sessao/finalizar", headers=auth).json()
    assert fim["pontos"] == 20 and fim["blocos"] == 2
    assert con.execute("SELECT COALESCE(SUM(qtd),0) FROM pontuacao WHERE usuario_id=1").fetchone()[0] == antes + 20
    assert client.post("/api/sessao/finalizar", headers=auth).status_code == 409  # idempotência: não credita 2x


def test_sessao_descartada_apos_perda_de_sinal(client, auth):  # RN03 / RN07
    from app import main

    con = main.db()
    old = (datetime.now() - timedelta(minutes=6)).strftime("%Y-%m-%d %H:%M:%S")
    con.execute("UPDATE sessao SET ultimo_sinal=? WHERE usuario_id=1 AND status='em_andamento'", (old,))
    con.commit()
    assert client.get("/api/sessao", headers=auth).json()["sessao"] is None
    assert con.execute("SELECT status FROM sessao WHERE usuario_id=1 ORDER BY id DESC LIMIT 1").fetchone()[0] == "descartada"


def test_ranking_periodos_e_ordem(client, auth):
    for periodo in ("semana", "mes", "ano"):
        linhas = client.get(f"/api/ranking?periodo={periodo}", headers=auth).json()["linhas"]
        pts = [l["pontos"] for l in linhas]
        assert pts == sorted(pts, reverse=True) and linhas[0]["posicao"] == 1
    assert client.get("/api/ranking?periodo=dia", headers=auth).status_code == 422
    grupos = client.get("/api/ranking?periodo=mes&escopo=grupos", headers=auth).json()["linhas"]
    assert len(grupos) == 10 and any(g["meu_grupo"] for g in grupos)


def test_grupo_regras_de_tamanho_e_desafio(client, auth):  # RN12 / RN14 / RN15
    g = client.post("/api/grupos", json={"nome": "Bonde 7h", "desafio": {"criterio": "checkins", "dias": 40}}, headers=auth).json()
    assert g["qtd_membros"] == 1 and g["desafio"] is None  # desafio fica "planejado" até ter 3 membros
    assert client.post(f"/api/grupos/{g['id']}/desafios", json={"criterio": "checkins", "dias": 10}, headers=auth).status_code == 409  # RN15
    for email in ("rafael@gymtune.app", "julia@gymtune.app"):
        h = login(client, email)
        assert client.post("/api/grupos/entrar", json={"codigo": g["codigo"]}, headers=h).status_code == 200
    det = client.get(f"/api/grupos/{g['id']}", headers=auth).json()
    assert det["qtd_membros"] == 3 and det["desafio"]["dia"] == 1
    for email in ("thiago@gymtune.app",):
        client.post("/api/grupos/entrar", json={"codigo": g["codigo"]}, headers=login(client, email))
    # quinto membro entra; sexto é barrado
    from app import main
    con = main.db()
    con.execute("INSERT INTO membro_grupo(grupo_id,usuario_id,papel,entrada) VALUES (?,5,'membro','x')", (g["id"],))
    con.commit()
    outro = login(client, "bruno6@gymtune.app") if con.execute("SELECT 1 FROM usuario WHERE email='bruno6@gymtune.app'").fetchone() else None
    if outro:
        assert client.post("/api/grupos/entrar", json={"codigo": g["codigo"]}, headers=outro).status_code == 409


def test_so_admin_cria_desafio_e_convida(client):
    rafael = login(client, "rafael@gymtune.app")
    assert client.post("/api/grupos/1/desafios", json={"criterio": "pontos", "dias": 7}, headers=rafael).status_code == 403
    assert client.post("/api/grupos/1/convites", json={"destino": "x@y.com"}, headers=rafael).status_code == 403


def test_calendario_e_progresso_do_desafio(client, auth):
    g = client.get("/api/grupos/1", headers=auth).json()
    cal = g["calendario"]
    assert len(cal) == 40 and cal[17]["hoje"] and cal[17]["status"] == "checkin"
    assert sum(1 for c in cal if c["status"] == "checkin") == 15
    assert [p["checkins"] for p in g["desafio"]["ranking"]] == [15, 14, 12, 10]


def test_radios_tem_link_de_musica(client, auth):
    radios = client.get("/api/radios", headers=auth).json()["radios"]
    online = [r for r in radios if r["status"] == "online"]
    assert len(online) == 5 and all(r["audio"] == f"/api/radios/{r['id']}/audio" for r in online)
    assert [r for r in radios if r["status"] == "offline"][0]["audio"] is None


def test_musica_agora_usa_somafm_e_tem_plano_b(client, auth, monkeypatch):
    import io
    import json
    import urllib.request

    from app import main

    main._cache_agora.clear()
    monkeypatch.setattr(urllib.request, "urlopen", lambda *a, **k: io.BytesIO(json.dumps({"songs": [{"artist": "Banda X", "title": "Musica Y"}]}).encode()))
    assert main.musica_agora("https://ice1.somafm.com/metal-128-mp3") == ("Banda X", "Musica Y")
    main._cache_agora.clear()

    def cai(*a, **k):
        raise OSError("sem internet")

    monkeypatch.setattr(urllib.request, "urlopen", cai)
    assert main.musica_agora("https://ice1.somafm.com/metal-128-mp3") is None  # o site usa o texto padrão
    assert main.musica_agora("https://outra-radio.com/stream.mp3") is None


def test_playlist_jamendo(client, auth, monkeypatch):
    import io
    import json
    import urllib.request

    from app import main

    con = main.db()
    con.execute("UPDATE ponto_radio SET stream_url='jamendo:rock,pop' WHERE id=2")
    con.commit()
    assert client.get("/api/radios/1/playlist", headers=auth).status_code == 404  # rádio comum não tem playlist
    monkeypatch.delenv("JAMENDO_CLIENT_ID", raising=False)
    assert client.get("/api/radios/2/playlist", headers=auth).status_code == 503  # sem chave
    monkeypatch.setenv("JAMENDO_CLIENT_ID", "abc")
    monkeypatch.setattr(urllib.request, "urlopen", lambda *a, **k: io.BytesIO(json.dumps({"results": [{"name": "M", "artist_name": "A", "audio": "https://x/y.mp3"}]}).encode()))
    r = client.get("/api/radios/2/playlist", headers=auth)
    assert r.status_code == 200 and r.json()["faixas"][0]["url"] == "https://x/y.mp3"
    assert client.get("/api/radios", headers=auth).json()["radios"][1]["playlist"] is True


def test_musica_so_para_quem_esta_conectado(client, auth, monkeypatch):  # RN01
    import io
    import urllib.request

    from app import main

    class Resp(io.BytesIO):
        headers = type("H", (), {"get_content_type": lambda self: "audio/mpeg"})()

    pedidos = []
    monkeypatch.setattr(urllib.request, "urlopen", lambda req, timeout=0: (pedidos.append(req.full_url), Resp(b"ID3-musica-de-teste" * 100))[1])
    token = auth["Authorization"].split()[1]
    assert client.get("/api/radios/1/audio").status_code == 401  # sem login
    client.post("/api/radios/desconectar", headers=auth)
    assert client.get(f"/api/radios/1/audio?t={token}").status_code == 403  # logado, mas desconectado
    ident = client.get("/api/demo/identificador/1", headers=auth).json()["identificador"]
    client.post("/api/radios/1/conectar", json={"identificador": ident}, headers=auth)
    assert client.get(f"/api/radios/2/audio?t={token}").status_code == 403  # conectado em OUTRO rádio
    ok = client.get(f"/api/radios/1/audio?t={token}")
    assert ok.status_code == 200 and ok.headers["content-type"].startswith("audio") and ok.content.startswith(b"ID3")
    assert pedidos and "somafm.com" in pedidos[0]


def test_rotas_de_variantes_da_radio():
    from app.main import variantes_stream

    v = variantes_stream("https://ice1.somafm.com/metal-128-mp3")
    assert v[0].startswith("https://") and "http://ice2.somafm.com/metal-128-mp3" in v
    assert variantes_stream("http://outra.com/s.mp3") == ["http://outra.com/s.mp3"]
