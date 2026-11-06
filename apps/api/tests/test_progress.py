from datetime import date, timedelta

import pytest

from tools import store

TODAY = date(2026, 11, 7)
SID = "student-abc-123"


@pytest.fixture(autouse=True)
def tmp_db(tmp_path, monkeypatch):
    monkeypatch.setenv("PRISM_DB", str(tmp_path / "t.db"))


def _cards(*topics):
    store.add_cards(SID, [{"q": f"Q{i}", "a": "A", "topic": t} for i, t in enumerate(topics)], TODAY)
    return {c["q"]: c["id"] for c in store.due_cards(SID, TODAY)}


def test_empty_student():
    p = store.progress(SID, TODAY)
    assert p["empty"] is True and p["streak"] == 0 and p["recall_rate"] is None
    assert p["deck"]["total"] == 0 and p["topics"] == [] and p["focus_due"] == 0
    assert len(p["week"]) == 7 and p["week"][-1]["day"] == "2026-11-07" and p["week"][0]["day"] == "2026-11-01"
    assert p["struggles"] == {"quiz_miss": 0, "recall_fail": 0, "wrong_prediction": 0}


def test_deck_stages_and_due_counts():
    ids = _cards("a", "a", "b", "c")
    store.review_card(SID, ids["Q0"], "good", TODAY)     # learning, due tomorrow
    store.review_card(SID, ids["Q1"], "again", TODAY)    # lapsed: learning again, due tomorrow
    store.review_card(SID, ids["Q2"], "good", TODAY)     # learning, due tomorrow
    d = store.progress(SID, TODAY)["deck"]               # Q3 is untouched
    assert d == {"total": 4, "due_now": 1, "due_next_7": 3, "new": 1, "learning": 3, "mature": 0}


def test_mature_card_after_repeated_success():
    cid = _cards("a")["Q0"]
    for _ in range(4):                                   # intervals 1, 6, 15, 38 days
        store.review_card(SID, cid, "good", TODAY)
    d = store.progress(SID, TODAY)["deck"]
    assert d["mature"] == 1 and d["learning"] == 0 and d["due_now"] == 0


def test_week_counts_recall_rate_and_window():
    ids = _cards("a", "b", "c")
    store.review_card(SID, ids["Q0"], "good", TODAY)
    store.review_card(SID, ids["Q1"], "easy", TODAY)
    store.review_card(SID, ids["Q2"], "again", TODAY)
    store.review_card(SID, ids["Q0"], "good", TODAY - timedelta(days=3))
    store.review_card(SID, ids["Q0"], "good", TODAY - timedelta(days=8))   # outside the 7-day window
    p = store.progress(SID, TODAY)
    assert p["week"][-1] == {"day": "2026-11-07", "reviewed": 3, "missed": 1}
    assert p["week"][3]["reviewed"] == 1                 # three days back
    assert p["week_total"] == 4 and p["recall_rate"] == 75
    assert p["total_reviews"] == 5                       # the old review still counts overall


def test_streak_rules():
    cid = _cards("a")["Q0"]
    for back in (0, 1, 2):
        store.review_card(SID, cid, "good", TODAY - timedelta(days=back))
    assert store.progress(SID, TODAY)["streak"] == 3
    # not reviewed yet today, but yesterday counts: the streak is still alive
    assert store.progress(SID, TODAY + timedelta(days=1))["streak"] == 3
    # two days of silence breaks it
    assert store.progress(SID, TODAY + timedelta(days=2))["streak"] == 0


def test_streak_stops_at_a_gap():
    cid = _cards("a")["Q0"]
    for back in (0, 1, 3):                               # day 2 missing
        store.review_card(SID, cid, "good", TODAY - timedelta(days=back))
    assert store.progress(SID, TODAY)["streak"] == 2


def test_topics_struggles_weak_and_focus_due():
    _cards("friction", "friction", "pendulum")
    store.record_event(SID, "Friction", "quiz_miss", TODAY)
    store.record_event(SID, "friction", "quiz_miss", TODAY)
    store.record_event(SID, "block_on_incline", "wrong_prediction", TODAY)
    p = store.progress(SID, TODAY)
    assert p["weak"] == ["friction", "block_on_incline"]
    top = p["topics"][0]
    assert top["topic"] == "friction" and top["cards"] == 2 and top["due"] == 2 and top["struggles"] == 2 and top["weak"]
    assert [t["topic"] for t in p["topics"]][:2] == ["friction", "block_on_incline"]
    assert next(t for t in p["topics"] if t["topic"] == "pendulum")["weak"] is False
    assert p["struggles"] == {"quiz_miss": 2, "recall_fail": 0, "wrong_prediction": 1}
    assert p["focus_due"] == 2                           # two due cards sit on a weak topic
    assert p["recent"][0]["last_seen"] == "2026-11-07" and not p["empty"]


def test_again_creates_a_recall_fail_event():
    cid = _cards("friction")["Q0"]
    store.review_card(SID, cid, "again", TODAY)
    assert store.progress(SID, TODAY)["struggles"]["recall_fail"] == 1


def test_isolation_and_delete():
    cid = _cards("a")["Q0"]
    store.review_card(SID, cid, "good", TODAY)
    store.record_event(SID, "a", "quiz_miss", TODAY)
    assert store.progress("another-student-1", TODAY)["empty"] is True
    store.delete_student(SID)
    p = store.progress(SID, TODAY)
    assert p["empty"] is True and p["total_reviews"] == 0 and p["streak"] == 0


def test_existing_database_gains_the_reviews_table(tmp_path, monkeypatch):
    import sqlite3
    db = tmp_path / "old.db"
    c = sqlite3.connect(db)                              # a Day-5 database with no reviews table
    c.executescript("CREATE TABLE cards(id INTEGER PRIMARY KEY AUTOINCREMENT, student_id TEXT NOT NULL, topic TEXT NOT NULL,"
                    " q TEXT NOT NULL, a TEXT NOT NULL, ef REAL NOT NULL DEFAULT 2.5, interval INTEGER NOT NULL DEFAULT 0,"
                    " reps INTEGER NOT NULL DEFAULT 0, due TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(student_id, q));")
    c.execute("INSERT INTO cards(student_id, topic, q, a, due, created) VALUES(?,?,?,?,?,?)",
              (SID, "t", "Q", "A", "2026-11-07", "2026-11-07"))
    c.commit(); c.close()
    monkeypatch.setenv("PRISM_DB", str(db))
    cid = store.due_cards(SID, TODAY)[0]["id"]
    assert store.review_card(SID, cid, "good", TODAY)["interval"] == 1
    assert store.progress(SID, TODAY)["total_reviews"] == 1
