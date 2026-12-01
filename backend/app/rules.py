"""Regras de negócio puras do GymTune (sem acesso a banco).

Os números abaixo são os valores configuráveis da especificação:
RN04 (bloco de 15 min), RN11 (check-in), RN03 (tolerância) etc.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

BLOCK_MINUTES = 15          # RN04: a cada 15 min completos
BLOCK_POINTS = 10           # +10 pts por bloco
CHECKIN_POINTS = 20         # RN11: pontos fixos do check-in
DISCONNECT_LIMIT_MIN = 5    # RN03: acima disso a sessão é descartada
GROUP_MIN, GROUP_MAX = 3, 5  # RN12
CRITERIA = ("checkins", "pontos", "minutos")


def blocks_for(minutes: float) -> int:
    """RN04/RN05: só blocos completos de 15 min; fração não pontua."""
    return max(0, int(minutes // BLOCK_MINUTES))


def music_points(minutes: float) -> int:
    return blocks_for(minutes) * BLOCK_POINTS


def session_is_discarded(last_signal: datetime, now: datetime) -> bool:
    """RN03/RN07: conexão perdida por mais de 5 min descarta a sessão."""
    return (now - last_signal) > timedelta(minutes=DISCONNECT_LIMIT_MIN)


def minutes_between(start: datetime, end: datetime) -> float:
    return max(0.0, (end - start).total_seconds() / 60)


def week_start(d: date) -> date:
    """RN20: semana de segunda a domingo."""
    return d - timedelta(days=d.weekday())


def period_range(period: str, today: date) -> tuple[date, date]:
    """Retorna (início, fim) inclusivos do período do ranking (RN20)."""
    if period == "semana":
        s = week_start(today)
        return s, s + timedelta(days=6)
    if period == "mes":
        s = today.replace(day=1)
        nxt = (s.replace(day=28) + timedelta(days=4)).replace(day=1)
        return s, nxt - timedelta(days=1)
    if period == "ano":
        return date(today.year, 1, 1), date(today.year, 12, 31)
    raise ValueError("período inválido")


def rank_sort_key(row: dict) -> tuple:
    """RN22: desempate por mais check-ins, depois por quem chegou primeiro."""
    return (-row["pontos"], -row["checkins"], row.get("atingiu_em") or "")


def challenge_day(start: date, today: date, total_days: int) -> int:
    return min(total_days, max(1, (today - start).days + 1))


def can_join_group(members: int) -> bool:
    return members < GROUP_MAX


def can_start_challenge(members: int) -> bool:
    return members >= GROUP_MIN


def valid_checkin_conflict(prev_other_unit_at: datetime | None, now: datetime) -> bool:
    """RN25: check-ins em unidades diferentes em menos de 1h vão para revisão."""
    return prev_other_unit_at is not None and (now - prev_other_unit_at) < timedelta(hours=1)
