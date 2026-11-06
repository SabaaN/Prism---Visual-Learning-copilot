import json
from datetime import date, timedelta

import pytest

from agents.router import route
from agents.study import adapt, make_study
from tools import store
from tools.sm2 import schedule

TODAY = date(2026, 11, 7)


@pytest.fixture(autouse=True)
def tmp_db(tmp_path, monkeypatch):
    monkeypatch.setenv("PRISM_DB", str(tmp_path / "t.db"))


SID = "student-abc-123"


# ---------- SM-2 ----------
def test_sm2_progression_with_good_answers():
    ef, iv, reps = 2.5, 0, 0
    ef, iv, reps = schedule(ef, iv, reps, 4)
    assert (iv, reps) == (1, 1)
    ef, iv, reps = schedule(ef, iv, reps, 4)
    assert (iv, reps) == (6, 2)
    ef, iv, reps = schedule(ef, iv, reps, 4)
    assert (iv, reps) == (15, 3) and ef == 2.5


def test_sm2_again_resets_and_keeps_ef():
    assert schedule(2.2, 15, 3, 1) == (2.2, 1, 0)


def test_sm2_easy_raises_hard_lowers_and_floor():
    assert schedule(2.5, 6, 2, 5)[0] == 2.6
    assert schedule(2.5, 6, 2, 3)[0] == 2.36
    ef = 1.4
    for _ in range(5):
        ef, _, _ = schedule(ef, 6, 2, 3)
    assert ef == 1.3


# ---------- store ----------
def test_deck_review_flow():
    cards = [{"q": "What is F?", "a": "ma", "topic": "Newton"}, {"q": "What is v?", "a": "d/t", "topic": "motion"}]
    assert store.add_cards(SID, cards, TODAY) == 2
    assert store.add_cards(SID, cards, TODAY) == 0          # duplicates ignored
    assert store.deck_stats(SID, TODAY) == {"total": 2, "due": 2, "next_due": None}

    first = store.due_cards(SID, TODAY)[0]
    res = store.review_card(SID, first["id"], "good", TODAY)
    assert res["interval"] == 1 and res["due"] == (TODAY + timedelta(days=1)).isoformat()
    assert store.deck_stats(SID, TODAY)["due"] == 1
    assert store.deck_stats(SID, TODAY)["next_due"] == "2026-11-08"


def test_again_records_memory_and_reorders_due_cards():
    store.add_cards(SID, [{"q": "Q1", "a": "A", "topic": "alpha"}, {"q": "Q2", "a": "A", "topic": "friction"}], TODAY)
    q2 = [c for c in store.due_cards(SID, TODAY) if c["topic"] == "friction"][0]
    store.review_card(SID, q2["id"], "again", TODAY)       # fails: memory notes "friction"
    assert store.weak_topics(SID) == ["friction"]
    later = TODAY + timedelta(days=1)
    due = store.due_cards(SID, later)
    assert due[0]["topic"] == "friction" and due[0]["focus"] is True   # weak topic comes first


def test_memory_counts_and_isolation():
    store.record_event(SID, "Friction ", "quiz_miss", TODAY)
    store.record_event(SID, "friction", "quiz_miss", TODAY)
    store.record_event(SID, "pendulum", "wrong_prediction", TODAY)
    assert store.weak_topics(SID, 2) == ["friction", "pendulum"]
    assert store.memory_rows(SID)[0]["count"] == 2
    assert store.weak_topics("someone-else-1") == []


def test_review_wrong_student_and_delete():
    store.add_cards(SID, [{"q": "Q", "a": "A", "topic": "t"}], TODAY)
    cid = store.due_cards(SID, TODAY)[0]["id"]
    assert store.review_card("another-student-1", cid, "good", TODAY) is None
    store.record_event(SID, "t", "quiz_miss", TODAY)
    store.delete_student(SID)
    assert store.deck_stats(SID, TODAY)["total"] == 0 and store.weak_topics(SID) == []


def test_sid_validation():
    assert store.valid_sid("abcdef12-3456") and not store.valid_sid("short") and not store.valid_sid("bad id!!!!!")


# ---------- study agent ----------
GOOD = {
    "title": "Newton's laws",
    "notes": ["Net force: $F = ma$", "A 5 kg mass accelerates at 2 m/s^2."],
    "flashcards": [{"q": "State Newton's second law", "a": "$F = ma$", "topic": "Newton"},
                   {"q": "state newton's second law", "a": "dup", "topic": "Newton"},
                   {"q": "", "a": "empty question", "topic": "x"}],
    "questions": [
        {"q": "Which is the unit of force?", "options": ["Newton", "Joule", "Watt", "Pascal"], "answer": 0,
         "explanation": "Force is measured in newtons.", "topic": "units"},
        {"q": "Bad: duplicate options", "options": ["a", "a", "b", "c"], "answer": 0},
        {"q": "Bad: answer out of range", "options": ["a", "b", "c", "d"], "answer": 7},
        {"q": "Letter answer", "options": ["w", "x", "y", "z"], "answer": "C", "topic": "units"},
    ],
    "visible_text": ["F = ma", "5 kg", "2 m/s^2"],
}


class Fake:
    def __init__(self, payload):
        self.payload, self.prompts = payload, []

    def complete(self, prompt, image_bytes, mime="image/jpeg", max_tokens=None):
        self.prompts.append(prompt)
        return json.dumps(self.payload) if not isinstance(self.payload, str) else self.payload


def test_study_cleans_and_validates():
    pack = make_study(b"img", Fake(GOOD))
    assert len(pack["flashcards"]) == 1                    # duplicate and empty dropped
    assert len(pack["questions"]) == 2                     # two malformed dropped
    assert pack["qa"]["dropped"] == 4
    assert pack["qa"]["ungrounded_numbers"] == []


def test_shuffle_keeps_the_right_answer():
    pack = make_study(b"img", Fake(GOOD))
    q = [x for x in pack["questions"] if x["q"].startswith("Which is the unit")][0]
    assert q["options"][q["answer"]] == "Newton" and sorted(q["options"]) == ["Joule", "Newton", "Pascal", "Watt"]
    q2 = [x for x in pack["questions"] if x["q"] == "Letter answer"][0]
    assert q2["options"][q2["answer"]] == "y"


def test_number_grounding_flags_invented_numbers():
    bad = json.loads(json.dumps(GOOD))
    bad["notes"].append("The block weighs 98 kg.")
    assert make_study(b"img", Fake(bad))["qa"]["ungrounded_numbers"] == ["98"]


def test_weak_topics_reach_the_prompt_and_reorder_output():
    f = Fake(GOOD)
    pack = make_study(b"img", f, weak=["units"])
    assert "struggled with: units" in f.prompts[0]
    out = adapt(pack, ["units"])
    assert out["questions"][0]["focus"] is True and out["flashcards"][0]["focus"] is False


def test_study_retries_then_fails_cleanly():
    with pytest.raises(RuntimeError):
        make_study(b"img", Fake("not json at all"))
    with pytest.raises(RuntimeError):
        make_study(b"img", Fake({"title": "x", "notes": [], "flashcards": [], "questions": []}))


# ---------- router ----------
def test_router():
    sim = {"template": "pendulum", "values": {}, "missing": []}
    assert route({"diagram_type": "free body diagram", "summary": "a pendulum"}, sim)["primary"] == "simulate"
    r = route({"diagram_type": "whiteboard notes", "summary": "algebra"}, None)
    assert r["primary"] == "study" and r["available"] == ["accessible", "study"]
    assert route({"diagram_type": "bar chart", "summary": "dashboard of sales"}, None)["primary"] == "accessible"