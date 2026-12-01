from datetime import date, datetime, timedelta

from app import rules


def test_blocos_de_15_minutos_sem_proporcional():  # RN04 / RN05
    assert rules.blocks_for(14.9) == 0
    assert rules.blocks_for(15) == 1
    assert rules.blocks_for(44) == 2
    assert rules.music_points(45) == 30
    assert rules.music_points(10) == 0


def test_sessao_descartada_apos_5_min_sem_sinal():  # RN03 / RN07
    now = datetime(2026, 11, 26, 10, 0, 0)
    assert not rules.session_is_discarded(now - timedelta(minutes=5), now)
    assert rules.session_is_discarded(now - timedelta(minutes=5, seconds=1), now)


def test_periodos_do_ranking():  # RN20
    quinta = date(2026, 11, 26)
    assert rules.period_range("semana", quinta) == (date(2026, 11, 23), date(2026, 11, 29))
    assert rules.period_range("mes", quinta) == (date(2026, 11, 1), date(2026, 11, 30))
    assert rules.period_range("ano", quinta) == (date(2026, 1, 1), date(2026, 12, 31))


def test_desempate_por_checkins():  # RN22
    a = {"pontos": 100, "checkins": 5, "atingiu_em": "2026-11-02"}
    b = {"pontos": 100, "checkins": 7, "atingiu_em": "2026-11-03"}
    c = {"pontos": 90, "checkins": 20, "atingiu_em": "2026-11-01"}
    assert sorted([a, c, b], key=rules.rank_sort_key) == [b, a, c]


def test_limites_de_grupo():  # RN12
    assert rules.can_join_group(4) and not rules.can_join_group(5)
    assert not rules.can_start_challenge(2) and rules.can_start_challenge(3)


def test_checkin_em_outra_unidade_em_menos_de_1h_vai_para_revisao():  # RN25
    now = datetime(2026, 11, 26, 10, 0, 0)
    assert rules.valid_checkin_conflict(now - timedelta(minutes=30), now)
    assert not rules.valid_checkin_conflict(now - timedelta(hours=2), now)
    assert not rules.valid_checkin_conflict(None, now)
