"""API do GymTune (FastAPI) + servidor dos arquivos do frontend."""
from __future__ import annotations

import json
import os
import re
import secrets
import time
import urllib.parse
import urllib.request
import threading
import sqlite3
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from starlette.requests import Request
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from . import rules
from .db import FMT, close_all_connections, connect, init_db
from .security import hash_password, make_token, read_token, verify_password

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"

app = FastAPI(title="GymTune API", version="1.0")
_local = threading.local()
_init_lock = threading.Lock()
_ready = False


CAMPOS = {"nome": "nome", "email": "e-mail", "cpf": "CPF", "senha": "senha", "endereco": "endereço", "codigo": "código", "destino": "e-mail do convite",
          "dias": "número de dias", "criterio": "tipo de desafio", "identificador": "rádio", "lgpd": "aceite dos termos"}


@app.exception_handler(RequestValidationError)
async def erro_de_validacao(_: Request, exc: RequestValidationError):
    """Troca as mensagens em inglês do pydantic por frases simples em português."""
    e = exc.errors()[0]
    campo = CAMPOS.get(str(e["loc"][-1]), str(e["loc"][-1]))
    t = e["type"]
    if t == "string_too_short":
        msg = f"O campo {campo} está curto demais. Escreva um pouco mais."
    elif t == "string_too_long":
        msg = f"O campo {campo} está grande demais."
    elif t == "missing":
        msg = f"Faltou preencher: {campo}."
    elif t in ("greater_than_equal", "less_than_equal"):
        msg = "O número de dias precisa ficar entre 1 e 365." if campo == "número de dias" else f"O valor de {campo} está fora do limite."
    elif t == "value_error":
        msg = str(e.get("msg", "")).replace("Value error, ", "") or f"O campo {campo} não está certo."
    else:
        msg = f"O campo {campo} não está certo. Confira e tente de novo."
    return JSONResponse(status_code=422, content={"detail": msg})


def now() -> datetime:
    return datetime.now().replace(microsecond=0)


def db() -> sqlite3.Connection:
    """Uma conexão (SQLite ou PostgreSQL, via DATABASE_URL) por thread (o FastAPI executa rotas síncronas num pool de threads)."""
    global _ready
    if not _ready:
        with _init_lock:
            if not _ready:
                c = connect()
                init_db(c)
                c.close()
                _ready = True
    con = getattr(_local, "con", None)
    if con is None:
        con = _local.con = connect()
    return con


@app.on_event("startup")
def _ao_ligar() -> None:
    """Conecta no banco já na hora de ligar o servidor, assim o erro (se houver) aparece logo no terminal."""
    db()


def reset_connection() -> None:  # usado nos testes
    global _ready
    _ready = False
    con = getattr(_local, "con", None)
    if con is not None:
        try:
            con.close()
        except Exception:
            pass
    _local.con = None
    close_all_connections()


# ------------------------------------------------------------------ auth
def current_user(authorization: Optional[str] = Header(default=None)) -> sqlite3.Row:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Você precisa entrar na sua conta primeiro.")
    uid = read_token(authorization[7:])
    row = db().execute("SELECT * FROM usuario WHERE id=?", (uid,)).fetchone() if uid else None
    if not row:
        raise HTTPException(401, "Sua sessão acabou. Entre de novo, por favor.")
    return row


class LoginIn(BaseModel):
    email: str
    senha: str


class RegisterIn(BaseModel):
    nome: str = Field(min_length=3)
    email: str
    cpf: str
    senha: str = Field(min_length=8)
    endereco: str = Field(min_length=5)
    lgpd: bool

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Esse e-mail não parece certo")
        return v.strip()


def initials(nome: str) -> str:
    parts = [p for p in nome.replace(".", "").split() if p]
    return (parts[0][0] + (parts[1][0] if len(parts) > 1 and len(parts[1]) > 0 else "")).upper() if parts else "?"


def public_user(u: sqlite3.Row) -> dict:
    ac = db().execute("SELECT * FROM academia WHERE id=?", (u["academia_id"],)).fetchone()
    return {"id": u["id"], "nome": u["nome"], "primeiro_nome": u["nome"].split()[0], "email": u["email"], "iniciais": initials(u["nome"]),
            "cor": u["cor"], "academia": ac["nome"] if ac else None, "unidade": ac["unidade"] if ac else None, "desde": u["criado_em"][:10]}


def valid_cpf(cpf: str) -> bool:
    d = [int(c) for c in cpf if c.isdigit()]
    if len(d) != 11 or len(set(d)) == 1:
        return False
    for n in (9, 10):
        s = sum(d[i] * (n + 1 - i) for i in range(n))
        if (s * 10 % 11) % 10 != d[n]:
            return False
    return True


@app.post("/api/auth/login")
def login(body: LoginIn):
    u = db().execute("SELECT * FROM usuario WHERE lower(email)=lower(?)", (body.email.strip(),)).fetchone()
    if not u or not verify_password(body.senha, u["senha_hash"]):
        raise HTTPException(401, "E-mail ou senha errados. Confira e tente de novo.")
    return {"token": make_token(u["id"]), "usuario": public_user(u)}


@app.post("/api/auth/register", status_code=201)
def register(body: RegisterIn):
    if not body.lgpd:
        raise HTTPException(422, "Marque a caixinha dos Termos pra criar a conta.")
    if not valid_cpf(body.cpf):
        raise HTTPException(422, "Esse CPF não é válido. Confira os números.")
    con = db()
    if con.execute("SELECT 1 FROM usuario WHERE lower(email)=lower(?)", (body.email,)).fetchone():
        raise HTTPException(409, "Já existe uma conta com esse e-mail. Tente entrar.")
    colors = ["#FF5A36", "#FFB199", "#5DCAA5", "#B9B3FF", "#FFD36B", "#7CC8FF"]
    cur = con.execute(
        "INSERT INTO usuario(nome,email,senha_hash,cpf,endereco,academia_id,cor,lgpd_aceite,criado_em) VALUES (?,?,?,?,?,1,?,1,?)",
        (body.nome.strip(), body.email.lower(), hash_password(body.senha), "".join(c for c in body.cpf if c.isdigit()), body.endereco,
         colors[hash(body.email) % 6], now().strftime(FMT)),
    )
    con.commit()
    u = con.execute("SELECT * FROM usuario WHERE id=?", (cur.lastrowid,)).fetchone()
    return {"token": make_token(u["id"]), "usuario": public_user(u)}


@app.get("/api/me")
def me(u=Depends(current_user)):
    return public_user(u)


# ------------------------------------------------------------------ pontos / check-in
def credit(con, user_id: int, origem: str, qtd: int, ref: str, minutos: float = 0, when: datetime | None = None):
    """RNF08/RNF10: todo crédito vira uma linha do ledger (auditável)."""
    con.execute("INSERT INTO pontuacao(usuario_id,origem,qtd,criado_em,referencia,minutos) VALUES (?,?,?,?,?,?)",
                (user_id, origem, qtd, (when or now()).strftime(FMT), ref, minutos))


def do_checkin(con, u, metodo: str) -> dict:
    """RN08/RN10: um check-in válido por usuário/academia/dia (UNIQUE no banco)."""
    t = now()
    dia = t.date().isoformat()
    ex = con.execute("SELECT * FROM checkin WHERE usuario_id=? AND academia_id=? AND dia=?", (u["id"], u["academia_id"], dia)).fetchone()
    if ex:
        return {"novo": False, "hora": ex["criado_em"][11:16], "metodo": ex["metodo"], "pontos": ex["pontos"]}
    other = con.execute("SELECT criado_em FROM checkin WHERE usuario_id=? AND academia_id<>? ORDER BY criado_em DESC LIMIT 1",
                        (u["id"], u["academia_id"])).fetchone()
    prev = datetime.strptime(other["criado_em"], FMT) if other else None
    status = "revisao" if rules.valid_checkin_conflict(prev, t) else "valido"  # RN25
    con.execute("INSERT INTO checkin(usuario_id,academia_id,dia,criado_em,metodo,status,pontos) VALUES (?,?,?,?,?,?,?)",
                (u["id"], u["academia_id"], dia, t.strftime(FMT), metodo, status, rules.CHECKIN_POINTS))
    if status == "valido":
        credit(con, u["id"], "checkin", rules.CHECKIN_POINTS, f"checkin:{dia}")
    con.commit()
    return {"novo": True, "hora": t.strftime("%H:%M"), "metodo": metodo, "pontos": rules.CHECKIN_POINTS, "status": status}


def streak(con, user_id: int) -> int:
    days = {r[0] for r in con.execute("SELECT dia FROM checkin WHERE usuario_id=? AND status='valido'", (user_id,))}
    d, n = now().date(), 0
    if d.isoformat() not in days:
        d -= timedelta(days=1)
    while d.isoformat() in days:
        n += 1
        d -= timedelta(days=1)
    return n


class QrIn(BaseModel):
    codigo: str


@app.get("/api/checkin/hoje")
def checkin_today(u=Depends(current_user)):
    con = db()
    r = con.execute("SELECT * FROM checkin WHERE usuario_id=? AND academia_id=? AND dia=?", (u["id"], u["academia_id"], now().date().isoformat())).fetchone()
    metodo = {"bluetooth_auto": "automático via Bluetooth", "wifi_auto": "automático via Wi-Fi", "qrcode": "via QR Code"}
    return {"feito": bool(r), "hora": r["criado_em"][11:16] if r else None, "metodo": metodo.get(r["metodo"], r["metodo"]) if r else None,
            "pontos": rules.CHECKIN_POINTS, "sequencia": streak(con, u["id"])}


@app.post("/api/checkin/qr")
def checkin_qr(body: QrIn, u=Depends(current_user)):
    con = db()
    ac = con.execute("SELECT qr_token FROM academia WHERE id=?", (u["academia_id"],)).fetchone()
    if body.codigo.strip().upper() != ac["qr_token"]:
        raise HTTPException(422, "Esse código não é da sua academia. Confira o QR Code da recepção.")  # RN09
    return do_checkin(con, u, "qrcode")


# ------------------------------------------------------------------ rádios e sessão
def radio_dict(r: sqlite3.Row, ao_vivo: bool = False) -> dict:
    """stream_url pode ser: link de rádio da internet (https://...), ou "jamendo:rock,pop" (playlist da API Jamendo)."""
    su = r["stream_url"] or ""
    d = {"id": r["id"], "nome": r["nome"], "tipo": r["tipo_conexao"], "estilo": r["estilo"], "faixa": r["faixa"], "artista": r["artista"],
         "ouvindo": r["ouvindo"], "sinal": r["sinal"], "cor": r["cor"], "status": r["status"],
         "audio": f"/api/radios/{r['id']}/audio" if su.startswith("http") else None, "playlist": su.startswith("jamendo:")}
    if ao_vivo:  # só para o rádio em que o aluno está: tenta descobrir a música que está tocando agora
        agora = musica_agora(su)
        if agora:
            d["artista"], d["faixa"] = agora
    return d


_cache_agora: dict[str, tuple[float, tuple[str, str] | None]] = {}


def musica_agora(stream_url: str) -> tuple[str, str] | None:
    """Pergunta pra SomaFM qual música está tocando. Se der qualquer erro, devolve None e o site usa o texto padrão."""
    m = re.match(r"https?://[^/]*somafm\.com/([a-z0-9]+)-", stream_url)
    if not m:
        return None
    canal, t = m.group(1), time.time()
    if canal in _cache_agora and t - _cache_agora[canal][0] < 20:  # guarda 20s pra não ficar perguntando toda hora
        return _cache_agora[canal][1]
    res = None
    try:
        with urllib.request.urlopen(f"https://somafm.com/songs/{canal}.json", timeout=2) as f:
            songs = json.load(f).get("songs") or []
        if songs and songs[0].get("title"):
            res = (str(songs[0].get("artist") or "SomaFM"), str(songs[0]["title"]))
    except Exception:
        res = None
    _cache_agora[canal] = (t, res)
    return res


def active_session(con, user_id: int) -> sqlite3.Row | None:
    """Retorna a sessão em andamento; aplica RN03/RN07 (descarte após 5 min sem sinal)."""
    s = con.execute("SELECT * FROM sessao WHERE usuario_id=? AND status='em_andamento' ORDER BY id DESC LIMIT 1", (user_id,)).fetchone()
    if s and rules.session_is_discarded(datetime.strptime(s["ultimo_sinal"], FMT), now()):
        con.execute("UPDATE sessao SET status='descartada', fim=?, pontos=0 WHERE id=?", (now().strftime(FMT), s["id"]))
        con.commit()
        return None
    return s


def session_dict(con, s: sqlite3.Row) -> dict:
    t = now()
    start = datetime.strptime(s["inicio"], FMT)
    last = datetime.strptime(s["ultimo_sinal"], FMT)
    # sem sinal, o relógio da sessão para no último sinal (pausa — RN03)
    ref = t if s["conectado"] else last
    seg = max(0, int((ref - start).total_seconds()))
    blocos = rules.blocks_for(seg / 60)
    into = seg - blocos * rules.BLOCK_MINUTES * 60
    r = con.execute("SELECT * FROM ponto_radio WHERE id=?", (s["ponto_id"],)).fetchone()
    return {"id": s["id"], "segundos": seg, "bloco_segundos": rules.BLOCK_MINUTES * 60, "no_bloco": into, "falta": rules.BLOCK_MINUTES * 60 - into,
            "blocos": blocos, "pendentes": blocos * rules.BLOCK_POINTS, "conectado": bool(s["conectado"]), "radio": radio_dict(r, ao_vivo=bool(s["conectado"])),
            "tipo_conexao": r["tipo_conexao"], "pontos_por_bloco": rules.BLOCK_POINTS}


@app.get("/api/radios")
def list_radios(u=Depends(current_user)):
    con = db()
    rs = [radio_dict(r) for r in con.execute("SELECT * FROM ponto_radio WHERE academia_id=? ORDER BY id", (u["academia_id"],))]
    s = active_session(con, u["id"])
    conectado = None
    if s and s["conectado"]:
        conectado = session_dict(con, s)
    return {"radios": rs, "conectado": conectado, "online": sum(1 for r in rs if r["status"] == "online"), "total": len(rs)}


class ConnectIn(BaseModel):
    identificador: str


@app.post("/api/radios/{rid}/conectar")
def connect_radio(rid: int, body: ConnectIn, u=Depends(current_user)):
    con = db()
    r = con.execute("SELECT * FROM ponto_radio WHERE id=? AND academia_id=?", (rid, u["academia_id"])).fetchone()
    if not r:
        raise HTTPException(404, "Não achei esse rádio.")
    if r["status"] != "online":
        raise HTTPException(409, "Esse rádio está fora do ar agora. Escolha outro.")
    # RN01: o identificador (UUID do beacon / SSID) enviado pelo aparelho precisa bater com o cadastro
    if body.identificador != r["identificador"]:
        raise HTTPException(403, "Não consegui confirmar que você está perto desse rádio. Chegue mais perto ou use o QR Code.")
    s = active_session(con, u["id"])
    t = now().strftime(FMT)
    if s:
        con.execute("UPDATE sessao SET ponto_id=?, conectado=1, ultimo_sinal=? WHERE id=?", (rid, t, s["id"]))
    else:
        con.execute("INSERT INTO sessao(usuario_id,ponto_id,inicio,ultimo_sinal,status) VALUES (?,?,?,?,'em_andamento')", (u["id"], rid, t, t))
    con.commit()
    ci = do_checkin(con, u, "bluetooth_auto" if r["tipo_conexao"] == "bluetooth" else "wifi_auto")  # RN08
    s = active_session(con, u["id"])
    return {"sessao": session_dict(con, s), "checkin": ci}


@app.get("/api/demo/identificador/{rid}")
def demo_identifier(rid: int, u=Depends(current_user)):
    """SIMULADOR de rádio físico (modo demonstração).

    Em produção quem informa o identificador é o aparelho: UUID do beacon BLE (Web Bluetooth)
    ou SSID/gateway da rede da academia. Aqui devolvemos o valor cadastrado para que a demo
    funcione sem hardware. Desligue com GYMTUNE_DEMO=0.
    """
    if os.environ.get("GYMTUNE_DEMO", "1") != "1":
        raise HTTPException(404, "O modo de teste está desligado.")
    r = db().execute("SELECT identificador FROM ponto_radio WHERE id=? AND academia_id=?", (rid, u["academia_id"])).fetchone()
    if not r:
        raise HTTPException(404, "Ponto de rádio não encontrado.")
    return {"identificador": r["identificador"]}


@app.get("/api/radios/{rid}/playlist")
def radio_playlist(rid: int, u=Depends(current_user)):
    """Opcional: rádio montada pela API do Jamendo (música livre). Precisa da chave JAMENDO_CLIENT_ID (grátis em developer.jamendo.com)."""
    r = db().execute("SELECT stream_url FROM ponto_radio WHERE id=? AND academia_id=?", (rid, u["academia_id"])).fetchone()
    if not r or not (r["stream_url"] or "").startswith("jamendo:"):
        raise HTTPException(404, "Este rádio não usa playlist.")
    chave = os.environ.get("JAMENDO_CLIENT_ID")
    if not chave:
        raise HTTPException(503, "Falta a chave do Jamendo. Veja no README como pegar (é grátis).")
    q = urllib.parse.urlencode({"client_id": chave, "format": "json", "limit": 60, "audioformat": "mp32", "order": "popularity_week",
                                "tags": r["stream_url"][8:].replace(",", "+")})
    try:
        with urllib.request.urlopen(f"https://api.jamendo.com/v3.0/tracks/?{q}", timeout=6) as f:
            dados = json.load(f)
    except Exception:
        raise HTTPException(502, "Não consegui falar com o Jamendo agora. Tente de novo daqui a pouco.")
    faixas = [{"nome": t["name"], "artista": t["artist_name"], "url": t["audio"]} for t in dados.get("results", []) if t.get("audio")]
    if not faixas:
        raise HTTPException(404, "O Jamendo não achou músicas para essas tags.")
    return {"faixas": faixas}


def variantes_stream(u: str) -> list[str]:
    """Endereço da rádio + alternativas (http e outros servidores da SomaFM), pra tentar se o primeiro não responder."""
    lista = [u]
    if u.startswith("https://"):
        lista.append("http://" + u[8:])
    m = re.match(r"https?://ice\d\.somafm\.com(/.*)$", u)
    if m:
        lista += [f"http://{h}.somafm.com{m.group(1)}" for h in ("ice2", "ice4", "ice6", "ice1")]
    return list(dict.fromkeys(lista))


@app.get("/api/radios/{rid}/audio")
def radio_audio(rid: int, t: str = ""):
    """Música do rádio, repassada pelo NOSSO servidor (proxy). Só toca se o aluno estiver conectado nesse rádio (RN01).

    Vantagens: a rádio da internet não é acessada direto pelo navegador (sem bloqueio de origem/https),
    e quem não está conectado não consegue ouvir. O <audio> não manda cabeçalho de login, por isso o token vai em ?t=.
    """
    uid = read_token(t)
    if not uid:
        raise HTTPException(401, "Você precisa entrar na sua conta primeiro.")
    con = db()
    s = active_session(con, uid)
    if not s or not s["conectado"] or s["ponto_id"] != rid:
        raise HTTPException(403, "Conecte-se a esse rádio pra liberar a música.")
    r = con.execute("SELECT stream_url FROM ponto_radio WHERE id=?", (rid,)).fetchone()
    su = (r["stream_url"] if r else "") or ""
    if not su.startswith("http"):
        raise HTTPException(404, "Esse rádio não tem música configurada.")
    resp = None
    for alvo in variantes_stream(su):
        try:
            req = urllib.request.Request(alvo, headers={"Icy-MetaData": "0", "User-Agent": "GymTune/1.0"})
            resp = urllib.request.urlopen(req, timeout=8)
            break
        except Exception:
            continue
    if resp is None:
        raise HTTPException(502, "A rádio não respondeu. Veja a internet do servidor ou troque o link do rádio.")

    def gerar():
        try:
            while True:
                bloco = resp.read(8192)
                if not bloco:
                    break
                yield bloco
        finally:
            resp.close()

    tipo = resp.headers.get_content_type() if resp.headers else "audio/mpeg"
    return StreamingResponse(gerar(), media_type=tipo if tipo.startswith("audio") else "audio/mpeg", headers={"Cache-Control": "no-store"})


@app.post("/api/radios/desconectar")
def disconnect_radio(u=Depends(current_user)):
    con = db()
    s = active_session(con, u["id"])
    if s:
        con.execute("UPDATE sessao SET conectado=0 WHERE id=?", (s["id"],))
        con.commit()
    return {"ok": True}


@app.get("/api/sessao")
def get_session(u=Depends(current_user)):
    con = db()
    s = active_session(con, u["id"])
    return {"sessao": session_dict(con, s) if s else None}


@app.post("/api/sessao/heartbeat")
def heartbeat(u=Depends(current_user)):
    con = db()
    s = active_session(con, u["id"])
    if not s:
        return {"sessao": None}
    if s["conectado"]:
        con.execute("UPDATE sessao SET ultimo_sinal=? WHERE id=?", (now().strftime(FMT), s["id"]))
        con.commit()
        s = active_session(con, u["id"])
    return {"sessao": session_dict(con, s)}


@app.post("/api/sessao/finalizar")
def finish_session(u=Depends(current_user)):
    """RF08/RN06: os pontos pendentes só entram no saldo aqui."""
    con = db()
    s = active_session(con, u["id"])
    if not s:
        raise HTTPException(409, "Você não está com nenhum treino rolando.")
    d = session_dict(con, s)
    minutos = d["segundos"] / 60
    pontos = rules.music_points(minutos)
    con.execute("UPDATE sessao SET status='finalizada', fim=?, minutos=?, pontos=? WHERE id=?", (now().strftime(FMT), round(minutos, 2), pontos, s["id"]))
    if pontos:
        credit(con, u["id"], "musica", pontos, f"sessao:{s['id']}", minutos)
    con.commit()
    return {"minutos": round(minutos, 1), "blocos": d["blocos"], "pontos": pontos}


# ------------------------------------------------------------------ ranking
def window_points(con, start: date, end: date, user_ids: list[int] | None = None) -> dict[int, dict]:
    q = ("SELECT usuario_id, SUM(qtd) pts, SUM(CASE WHEN origem='checkin' THEN 1 ELSE 0 END) ck, SUM(minutos) mins, "
         "MIN(criado_em) first_at FROM pontuacao WHERE date(criado_em) BETWEEN ? AND ?")
    args: list = [start.isoformat(), end.isoformat()]
    if user_ids is not None:
        q += f" AND usuario_id IN ({','.join('?' * len(user_ids))})"
        args += user_ids
    q += " GROUP BY usuario_id"
    return {r["usuario_id"]: {"pontos": r["pts"] or 0, "checkins": r["ck"] or 0, "minutos": round(r["mins"] or 0), "atingiu_em": r["first_at"]} for r in con.execute(q, args)}


def ranked_users(con, period: str, academia_id: int) -> list[dict]:
    s, e = rules.period_range(period, now().date())
    ids = [r[0] for r in con.execute("SELECT id FROM usuario WHERE academia_id=?", (academia_id,))]
    data = window_points(con, s, e, ids)
    rows = []
    for r in con.execute(f"SELECT * FROM usuario WHERE id IN ({','.join('?' * len(ids))})", ids):
        d = data.get(r["id"], {"pontos": 0, "checkins": 0, "minutos": 0, "atingiu_em": None})
        rows.append({"usuario_id": r["id"], "nome": r["nome"], "iniciais": initials(r["nome"]), "cor": r["cor"], **d})
    rows = [r for r in rows if r["pontos"] > 0]
    rows.sort(key=rules.rank_sort_key)
    for i, r in enumerate(rows, 1):
        r["posicao"] = i
    return rows


def group_members(con, gid: int) -> list[sqlite3.Row]:
    return con.execute("SELECT u.*, m.papel FROM membro_grupo m JOIN usuario u ON u.id=m.usuario_id WHERE m.grupo_id=? ORDER BY m.entrada, CASE m.papel WHEN 'admin' THEN 0 ELSE 1 END, u.id", (gid,)).fetchall()


def ranked_groups(con, start: date, end: date) -> list[dict]:
    rows = []
    for g in con.execute("SELECT * FROM grupo WHERE status='ativo'"):
        ms = group_members(con, g["id"])
        ids = [m["id"] for m in ms]
        data = window_points(con, start, end, ids)
        rows.append({"grupo_id": g["id"], "nome": g["nome"], "membros": [{"iniciais": initials(m["nome"]), "cor": m["cor"]} for m in ms],
                     "qtd_membros": len(ms), "pontos": sum(d["pontos"] for d in data.values()),
                     "checkins": sum(d["checkins"] for d in data.values()), "atingiu_em": None})
    rows.sort(key=rules.rank_sort_key)
    for i, r in enumerate(rows, 1):
        r["posicao"] = i
    return rows


@app.get("/api/ranking")
def ranking(periodo: str = "semana", escopo: str = "usuarios", u=Depends(current_user)):
    if periodo not in ("semana", "mes", "ano"):
        raise HTTPException(422, "Período inválido (use semana, mes ou ano).")
    con = db()
    t = now()
    atualizado = "agora"
    if escopo == "usuarios":
        rows = ranked_users(con, periodo, u["academia_id"])
        for r in rows:
            r["voce"] = r["usuario_id"] == u["id"]
        return {"periodo": periodo, "atualizado": atualizado, "linhas": rows}
    s, e = rules.period_range(periodo, t.date())
    rows = ranked_groups(con, s, e)
    # variação "vs. out": posição no período anterior equivalente
    span = (e - s).days + 1
    prev = {r["grupo_id"]: r["posicao"] for r in ranked_groups(con, s - timedelta(days=span), s - timedelta(days=1))}
    meus = {r[0] for r in con.execute("SELECT grupo_id FROM membro_grupo WHERE usuario_id=?", (u["id"],))}
    for r in rows:
        r["variacao"] = prev.get(r["grupo_id"], r["posicao"]) - r["posicao"]
        r["meu_grupo"] = r["grupo_id"] in meus
    mes = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][t.month - 1]
    return {"periodo": periodo, "atualizado": atualizado, "rotulo": f"{mes.capitalize()} {t.year}", "total_grupos": len(rows), "linhas": rows}


@app.get("/api/pontos/semana")
def week_points(u=Depends(current_user)):
    s, e = rules.period_range("semana", now().date())
    con = db()
    rows = con.execute("SELECT origem, SUM(qtd) q FROM pontuacao WHERE usuario_id=? AND date(criado_em) BETWEEN ? AND ? GROUP BY origem",
                       (u["id"], s.isoformat(), e.isoformat())).fetchall()
    by = {r["origem"]: r["q"] for r in rows}
    return {"total": sum(by.values()), "musica": by.get("musica", 0), "checkin": by.get("checkin", 0)}


# ------------------------------------------------------------------ grupos e desafios
def challenge_progress(con, ch: sqlite3.Row, members: list[sqlite3.Row]) -> list[dict]:
    start = date.fromisoformat(ch["inicio"])
    end = start + timedelta(days=ch["dias"] - 1)
    data = window_points(con, start, min(end, now().date()), [m["id"] for m in members])
    out = []
    for m in members:
        d = data.get(m["id"], {"pontos": 0, "checkins": 0, "minutos": 0, "atingiu_em": None})
        out.append({"usuario_id": m["id"], "nome": m["nome"], "iniciais": initials(m["nome"]), "cor": m["cor"], **d})
    key = {"checkins": "checkins", "pontos": "pontos", "minutos": "minutos"}[ch["criterio"]]
    out.sort(key=lambda r: (-r[key], -r["checkins"], r["atingiu_em"] or ""))
    for i, r in enumerate(out, 1):
        r["posicao"] = i
    return out


CRIT_LABEL = {"checkins": "mais check-ins", "pontos": "mais pontos", "minutos": "mais minutos de música"}


def challenge_dict(con, ch: sqlite3.Row | None, members, user_id: int) -> dict | None:
    if not ch:
        return None
    start = date.fromisoformat(ch["inicio"])
    today = now().date()
    dia = rules.challenge_day(start, today, ch["dias"])
    prog = challenge_progress(con, ch, members)
    eu = next((p for p in prog if p["usuario_id"] == user_id), None)
    return {"id": ch["id"], "titulo": ch["titulo"], "criterio": ch["criterio"], "criterio_label": CRIT_LABEL[ch["criterio"]], "dias": ch["dias"],
            "dia": dia, "restantes": max(0, ch["dias"] - dia), "inicio": ch["inicio"], "status": ch["status"], "ranking": prog, "minha_posicao": eu}


def group_summary(con, g: sqlite3.Row, user_id: int) -> dict:
    ms = group_members(con, g["id"])
    ch = con.execute("SELECT * FROM desafio WHERE grupo_id=? AND status='ativo' ORDER BY id DESC LIMIT 1", (g["id"],)).fetchone()
    papel = next((m["papel"] for m in ms if m["id"] == user_id), None)
    return {"id": g["id"], "nome": g["nome"], "descricao": g["descricao"], "cor": g["cor"], "codigo": g["codigo"], "papel": papel,
            "qtd_membros": len(ms), "membros": [{"id": m["id"], "iniciais": initials(m["nome"]), "cor": m["cor"], "nome": m["nome"]} for m in ms],
            "desafio": challenge_dict(con, ch, ms, user_id)}


@app.get("/api/grupos")
def my_groups(u=Depends(current_user)):
    con = db()
    gs = con.execute("SELECT g.* FROM grupo g JOIN membro_grupo m ON m.grupo_id=g.id WHERE m.usuario_id=? AND g.status='ativo' ORDER BY (m.papel='admin') DESC, g.id", (u["id"],)).fetchall()
    out = [group_summary(con, g, u["id"]) for g in gs]
    return {"grupos": out, "desafios_ativos": sum(1 for g in out if g["desafio"])}


@app.get("/api/grupos/{gid}")
def group_detail(gid: int, u=Depends(current_user)):
    con = db()
    g = con.execute("SELECT * FROM grupo WHERE id=?", (gid,)).fetchone()
    if not g or not con.execute("SELECT 1 FROM membro_grupo WHERE grupo_id=? AND usuario_id=?", (gid, u["id"])).fetchone():
        raise HTTPException(404, "Não achei esse grupo.")
    out = group_summary(con, g, u["id"])
    ch = out["desafio"]
    cal = []
    if ch:
        start = date.fromisoformat(ch["inicio"])
        today = now().date()
        mine = {r[0] for r in con.execute("SELECT dia FROM checkin WHERE usuario_id=? AND status='valido'", (u["id"],))}
        for i in range(ch["dias"]):
            d = start + timedelta(days=i)
            st = "checkin" if d.isoformat() in mine else ("faltou" if d < today else ("hoje" if d == today else "seguir"))
            cal.append({"n": i + 1, "status": st, "hoje": d == today})
    out["calendario"] = cal
    out["convites"] = [{"destino": r["destino"], "status": r["status"]} for r in con.execute("SELECT * FROM convite WHERE grupo_id=? ORDER BY id", (gid,))]
    return out


class ChallengeIn(BaseModel):
    titulo: Optional[str] = None
    criterio: str
    dias: int = Field(ge=1, le=365)
    inicio: Optional[date] = None


class GroupIn(BaseModel):
    nome: str = Field(min_length=2, max_length=40)
    descricao: Optional[str] = None
    cor: str = "#FF5A36"
    desafio: Optional[ChallengeIn] = None


def new_code(con, nome: str) -> str:
    base = "".join(c for c in nome.upper() if c.isalnum())[:6] or "GRUPO"
    while True:
        code = f"{base}-{secrets.token_hex(2).upper()}"
        if not con.execute("SELECT 1 FROM grupo WHERE codigo=?", (code,)).fetchone():
            return code


def add_challenge(con, gid: int, ch: ChallengeIn, members: int) -> None:
    if ch.criterio not in rules.CRITERIA:
        raise HTTPException(422, "Tipo de desafio inválido.")
    # RN15: sem dois desafios ativos/planejados com o mesmo critério no grupo
    if con.execute("SELECT 1 FROM desafio WHERE grupo_id=? AND criterio=? AND status IN ('ativo','planejado')", (gid, ch.criterio)).fetchone():
        raise HTTPException(409, "Esse grupo já tem um desafio desse tipo rolando.")
    status = "ativo" if rules.can_start_challenge(members) else "planejado"  # RN12: precisa de 3+ membros
    con.execute("INSERT INTO desafio(grupo_id,titulo,criterio,inicio,dias,status) VALUES (?,?,?,?,?,?)",
                (gid, ch.titulo or f"Desafio {ch.dias} dias", ch.criterio, (ch.inicio or now().date()).isoformat(), ch.dias, status))


@app.post("/api/grupos", status_code=201)
def create_group(body: GroupIn, u=Depends(current_user)):
    con = db()
    t = now().strftime(FMT)
    cur = con.execute("INSERT INTO grupo(nome,descricao,cor,criador_id,codigo,criado_em) VALUES (?,?,?,?,?,?)",
                      (body.nome.strip(), body.descricao, body.cor, u["id"], new_code(con, body.nome), t))
    gid = cur.lastrowid
    con.execute("INSERT INTO membro_grupo(grupo_id,usuario_id,papel,entrada) VALUES (?,?,'admin',?)", (gid, u["id"], t))
    if body.desafio:
        add_challenge(con, gid, body.desafio, 1)
    con.commit()
    return group_detail(gid, u)


class JoinIn(BaseModel):
    codigo: str


@app.post("/api/grupos/entrar")
def join_group(body: JoinIn, u=Depends(current_user)):
    con = db()
    g = con.execute("SELECT * FROM grupo WHERE upper(codigo)=upper(?)", (body.codigo.strip(),)).fetchone()
    if not g:
        raise HTTPException(404, "Esse código não existe. Confira com seu amigo.")
    if con.execute("SELECT 1 FROM membro_grupo WHERE grupo_id=? AND usuario_id=?", (g["id"], u["id"])).fetchone():
        raise HTTPException(409, "Você já está nesse grupo!")
    n = len(group_members(con, g["id"]))
    if not rules.can_join_group(n):  # RN12: máximo 5
        raise HTTPException(409, "Esse grupo já está cheio (5 de 5).")
    con.execute("INSERT INTO membro_grupo(grupo_id,usuario_id,papel,entrada) VALUES (?,?,'membro',?)", (g["id"], u["id"], now().strftime(FMT)))
    if rules.can_start_challenge(n + 1):
        con.execute("UPDATE desafio SET status='ativo' WHERE grupo_id=? AND status='planejado'", (g["id"],))
    con.commit()
    return group_detail(g["id"], u)


class InviteIn(BaseModel):
    destino: str = Field(min_length=3)


@app.post("/api/grupos/{gid}/convites", status_code=201)
def invite(gid: int, body: InviteIn, u=Depends(current_user)):
    con = db()
    g = group_detail(gid, u)
    if g["papel"] != "admin":
        raise HTTPException(403, "Só quem criou o grupo pode convidar.")  # RF12
    con.execute("INSERT INTO convite(grupo_id,destino) VALUES (?,?)", (gid, body.destino.strip()))
    con.commit()
    return group_detail(gid, u)


@app.post("/api/grupos/{gid}/desafios", status_code=201)
def create_challenge(gid: int, body: ChallengeIn, u=Depends(current_user)):
    con = db()
    g = group_detail(gid, u)
    if g["papel"] != "admin":
        raise HTTPException(403, "Só quem criou o grupo pode criar desafios.")  # RN14
    add_challenge(con, gid, body, g["qtd_membros"])
    con.commit()
    return group_detail(gid, u)


# ------------------------------------------------------------------ histórico e perfil
@app.get("/api/historico")
def history(u=Depends(current_user)):
    con = db()
    rows = con.execute("SELECT * FROM pontuacao WHERE usuario_id=? ORDER BY criado_em DESC, id DESC LIMIT 60", (u["id"],)).fetchall()
    sess = con.execute("SELECT * FROM sessao WHERE usuario_id=? AND status<>'em_andamento' ORDER BY inicio DESC LIMIT 30", (u["id"],)).fetchall()
    return {"pontos": [{"origem": r["origem"], "qtd": r["qtd"], "quando": r["criado_em"], "minutos": round(r["minutos"])} for r in rows],
            "sessoes": [{"inicio": s["inicio"], "minutos": round(s["minutos"]), "status": s["status"], "pontos": s["pontos"]} for s in sess]}


@app.get("/api/perfil")
def profile(u=Depends(current_user)):
    con = db()
    total = con.execute("SELECT COALESCE(SUM(qtd),0) FROM pontuacao WHERE usuario_id=?", (u["id"],)).fetchone()[0]
    s, e = rules.period_range("mes", now().date())
    mes = window_points(con, s, e, [u["id"]]).get(u["id"], {"checkins": 0})
    treinos = con.execute("SELECT COUNT(*) FROM sessao WHERE usuario_id=? AND status='finalizada' AND date(inicio) BETWEEN ? AND ?", (u["id"], s.isoformat(), e.isoformat())).fetchone()[0]
    mins = con.execute("SELECT COALESCE(SUM(minutos),0) FROM sessao WHERE usuario_id=? AND status='finalizada'", (u["id"],)).fetchone()[0]
    rec = con.execute("SELECT * FROM pontuacao WHERE usuario_id=? ORDER BY criado_em DESC, id DESC LIMIT 4", (u["id"],)).fetchall()
    grupos = []
    for g in my_groups(u)["grupos"]:
        ch = g["desafio"]
        pos = ch["minha_posicao"]["posicao"] if ch and ch["minha_posicao"] else None
        grupos.append({"id": g["id"], "nome": g["nome"], "cor": g["cor"], "posicao": pos})
    return {"usuario": public_user(u), "pontos_totais": total, "treinos_mes": treinos, "checkins_mes": mes["checkins"], "sequencia": streak(con, u["id"]),
            "minutos_musica": round(mins),
            "atividade": [{"origem": r["origem"], "qtd": r["qtd"], "minutos": round(r["minutos"]), "quando": r["criado_em"]} for r in rec], "grupos": grupos}


@app.get("/api/saude")
def health():
    return {"ok": True}


# ------------------------------------------------------------------ frontend estático
@app.get("/")
def landing():
    return FileResponse(FRONTEND / "index.html")


app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")
