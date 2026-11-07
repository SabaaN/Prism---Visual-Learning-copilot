import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "eval"))
from score import close, score_case, summarise

CASE = {"file": "a.png", "template": "pendulum", "values": {"length_m": 1.5, "start_angle_deg": 25}, "missing": []}


def test_close_relative_and_zero():
    assert close(1.52, 1.5, 0.05) and not close(1.7, 1.5, 0.05)
    assert close(0.0, 0, 0.05) and not close(None, 1, 0.05)


def test_perfect_read():
    r = score_case(CASE, {"template": "pendulum", "values": {"length_m": 1.5, "start_angle_deg": 25}, "missing": []}, 0.05)
    assert r["template_ok"] and r["values_ok"] and r["wrong"] == []


def test_wrong_value_and_flagged_missing_count_as_wrong():
    r = score_case(CASE, {"template": "pendulum", "values": {"length_m": 1.5, "start_angle_deg": 40}, "missing": []}, 0.05)
    assert r["wrong"] == ["start_angle_deg"] and not r["values_ok"]
    r = score_case(CASE, {"template": "pendulum", "values": {"length_m": 1.5, "start_angle_deg": 25}, "missing": ["length_m"]}, 0.05)
    assert r["wrong"] == ["length_m"]


def test_wrong_template_and_failed_call():
    r = score_case(CASE, {"template": "projectile", "values": {}, "missing": []}, 0.05)
    assert not r["template_ok"] and not r["values_ok"]
    assert not score_case(CASE, None, 0.05)["ok_read"]


def test_decline_case_has_no_value_score():
    chart = {"file": "c.png", "template": "unknown", "values": {}, "missing": []}
    r = score_case(chart, {"template": "unknown", "values": {}, "missing": []}, 0.05)
    assert r["template_ok"] and r["values_ok"] is None


def test_missing_honesty():
    case = {"file": "m.png", "template": "pendulum", "values": {"length_m": 1.5}, "missing": ["mass_kg"]}
    ok = score_case(case, {"template": "pendulum", "values": {"length_m": 1.5}, "missing": ["mass_kg"]}, 0.05)
    bad = score_case(case, {"template": "pendulum", "values": {"length_m": 1.5}, "missing": []}, 0.05)
    assert ok["missing_ok"] and not bad["missing_ok"]


def test_summarise_counts():
    rows = [score_case(CASE, {"template": "pendulum", "values": {"length_m": 1.5, "start_angle_deg": 25}, "missing": []}, 0.05),
            score_case(CASE, {"template": "atwood", "values": {}, "missing": []}, 0.05)]
    m = {x["name"]: x for x in summarise(rows)}
    assert (m["Right diagram type"]["correct"], m["Right diagram type"]["total"]) == (1, 2)
    assert m["Asks instead of inventing"]["total"] == 0
