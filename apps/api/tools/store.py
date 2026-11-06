"""Tiny SQLite store: flashcard deck (SM-2 state), review log and the student memory table.
Only text is stored. No images, no names, just a pseudonymous student id."""
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

from tools.sm2 import GRADES, schedule
from tools.topics import matches_weak, norm_topic

SID_PATTERN = r"^[A-Za-z0-9_-]{8,64}$"
MATURE_DAYS = 21          # a card whose next review is 3+ weeks away counts as mature
ERROR_TYPES = ("quiz_miss", "recall_fail", "wrong_prediction")

SCHEMA = """
CREATE TABLE IF NOT EXISTS cards(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL, topic TEXT NOT NULL, q TEXT NOT NULL, a TEXT NOT NULL,
  ef REAL NOT NULL DEFAULT 2.5, interval INTEGER NOT NULL DEFAULT 0, reps INTEGER NOT NULL DEFAULT 0,
  due TEXT NOT NULL, created TEXT NOT NULL,
  UNIQUE(student_id, q));
CREATE TABLE IF NOT EXISTS memory(
  student_id TEXT NOT NULL, topic TEXT NOT NULL, error_type TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0, last_seen TEXT NOT NULL,
  PRIMARY KEY(student_id, topic, error_type));
CREATE TABLE IF NOT EXISTS reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL, topic TEXT NOT NULL, grade TEXT NOT NULL, day TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_reviews_student ON reviews(student_id, day);
"""


def valid_sid(s: str) -> bool:
    return bool(re.match(SID_PATTERN, s or ""))


@contextmanager
def conn():
    path = Path(os.getenv("PRISM_DB", ".cache/prism.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(path)
    c.row_factory = sqlite3.Row
    c.executescript(SCHEMA)          # CREATE IF NOT EXISTS: an existing database gains the new table
    try:
        yield c
        c.commit()
    finally:
        c.close()


def _today(today: Optional[date]) -> date:
    return today or date.today()


# ---------------- memory ----------------
def record_event(sid: str, topic: str, error_type: str, today: Optional[date] = None) -> None:
    with conn() as c:
        c.execute(
            "INSERT INTO memory(student_id, topic, error_type, count, last_seen) VALUES(?,?,?,1,?) "
            "ON CONFLICT(student_id, topic, error_type) DO UPDATE SET count = count + 1, last_seen = excluded.last_seen",
            (sid, norm_topic(topic), error_type, _today(today).isoformat()))


def weak_topics(sid: str, limit: int = 3) -> list[str]:
    with conn() as c:
        rows = c.execute(
            "SELECT topic, SUM(count) AS n, MAX(last_seen) AS seen FROM memory WHERE student_id=? "
            "GROUP BY topic ORDER BY n DESC, seen DESC, topic LIMIT ?", (sid, limit)).fetchall()
    return [r["topic"] for r in rows]


def memory_rows(sid: str) -> list[dict]:
    with conn() as c:
        rows = c.execute(
            "SELECT topic, error_type, count, last_seen FROM memory WHERE student_id=? "
            "ORDER BY count DESC, last_seen DESC LIMIT 20", (sid,)).fetchall()
    return [dict(r) for r in rows]


# ---------------- deck ----------------
def add_cards(sid: str, cards: list[dict], today: Optional[date] = None) -> int:
    t = _today(today).isoformat()
    added = 0
    with conn() as c:
        for card in cards:
            cur = c.execute(
                "INSERT OR IGNORE INTO cards(student_id, topic, q, a, due, created) VALUES(?,?,?,?,?,?)",
                (sid, norm_topic(card.get("topic")), card["q"], card["a"], t, t))
            added += cur.rowcount
    return added


def deck_stats(sid: str, today: Optional[date] = None) -> dict:
    t = _today(today).isoformat()
    with conn() as c:
        total = c.execute("SELECT COUNT(*) FROM cards WHERE student_id=?", (sid,)).fetchone()[0]
        due = c.execute("SELECT COUNT(*) FROM cards WHERE student_id=? AND due<=?", (sid, t)).fetchone()[0]
        nxt = c.execute("SELECT MIN(due) FROM cards WHERE student_id=? AND due>?", (sid, t)).fetchone()[0]
    return {"total": total, "due": due, "next_due": nxt}


def due_cards(sid: str, today: Optional[date] = None, limit: int = 20) -> list[dict]:
    t = _today(today).isoformat()
    weak = weak_topics(sid, 3)
    with conn() as c:
        rows = [dict(r) for r in c.execute(
            "SELECT id, topic, q, a, interval, reps, due FROM cards WHERE student_id=? AND due<=?", (sid, t))]
    for r in rows:
        r["focus"] = matches_weak(r["topic"], weak)
    rows.sort(key=lambda r: (not r["focus"], r["due"], r["id"]))   # weak topics first
    return rows[:limit]


def review_card(sid: str, card_id: int, grade: str, today: Optional[date] = None) -> Optional[dict]:
    quality = GRADES[grade]
    base = _today(today)
    with conn() as c:
        row = c.execute("SELECT * FROM cards WHERE id=? AND student_id=?", (card_id, sid)).fetchone()
        if row is None:
            return None
        ef, interval, reps = schedule(row["ef"], row["interval"], row["reps"], quality)
        due = (base + timedelta(days=interval)).isoformat()
        c.execute("UPDATE cards SET ef=?, interval=?, reps=?, due=? WHERE id=?", (ef, interval, reps, due, card_id))
        c.execute("INSERT INTO reviews(student_id, topic, grade, day) VALUES(?,?,?,?)",
                  (sid, row["topic"], grade, base.isoformat()))
        topic = row["topic"]
    if grade == "again":
        record_event(sid, topic, "recall_fail", base)
    return {"interval": interval, "due": due, "ef": ef, "reps": reps}


def delete_student(sid: str) -> None:
    with conn() as c:
        c.execute("DELETE FROM cards WHERE student_id=?", (sid,))
        c.execute("DELETE FROM memory WHERE student_id=?", (sid,))
        c.execute("DELETE FROM reviews WHERE student_id=?", (sid,))


# ---------------- progress ----------------
def _streak(days: set[str], today: date) -> int:
    """Consecutive days with at least one review. A streak is still alive if you reviewed yesterday."""
    d = today if today.isoformat() in days else today - timedelta(days=1)
    n = 0
    while d.isoformat() in days:
        n += 1
        d -= timedelta(days=1)
    return n


def progress(sid: str, today: Optional[date] = None) -> dict:
    t = _today(today)
    t_iso = t.isoformat()
    horizon = (t + timedelta(days=7)).isoformat()
    first_day = t - timedelta(days=6)

    with conn() as c:
        cards = [dict(r) for r in c.execute(
            "SELECT topic, interval, reps, due FROM cards WHERE student_id=?", (sid,))]
        logs = [dict(r) for r in c.execute(
            "SELECT grade, day FROM reviews WHERE student_id=?", (sid,))]
        mem_topics = {r["topic"]: r["n"] for r in c.execute(
            "SELECT topic, SUM(count) AS n FROM memory WHERE student_id=? GROUP BY topic", (sid,))}
        by_type = {k: 0 for k in ERROR_TYPES}
        for r in c.execute("SELECT error_type, SUM(count) AS n FROM memory WHERE student_id=? GROUP BY error_type", (sid,)):
            by_type[r["error_type"]] = r["n"]
        recent = [dict(r) for r in c.execute(
            "SELECT topic, error_type, count, last_seen FROM memory WHERE student_id=? "
            "ORDER BY last_seen DESC, count DESC, topic LIMIT 5", (sid,))]
    weak = weak_topics(sid, 3)

    # deck: where every card sits right now
    deck = {"total": len(cards), "due_now": 0, "due_next_7": 0, "new": 0, "learning": 0, "mature": 0}
    focus_due = 0
    for card in cards:
        if card["due"] <= t_iso:
            deck["due_now"] += 1
            if matches_weak(card["topic"], weak):
                focus_due += 1
        elif card["due"] <= horizon:
            deck["due_next_7"] += 1
        if card["reps"] == 0 and card["interval"] == 0:
            deck["new"] += 1
        elif card["interval"] >= MATURE_DAYS:
            deck["mature"] += 1
        else:
            deck["learning"] += 1          # includes cards that lapsed and are being relearned

    # last seven days of reviewing, oldest first, always seven entries
    days = {(first_day + timedelta(days=i)).isoformat(): {"reviewed": 0, "missed": 0} for i in range(7)}
    for log in logs:
        if log["day"] in days:
            days[log["day"]]["reviewed"] += 1
            if log["grade"] == "again":
                days[log["day"]]["missed"] += 1
    week = [{"day": d, **v} for d, v in days.items()]
    week_total = sum(w["reviewed"] for w in week)
    week_missed = sum(w["missed"] for w in week)
    recall_rate = round(100 * (week_total - week_missed) / week_total) if week_total else None

    # topics: what you hold, what is due, where you struggle
    topics: dict[str, dict] = {}
    for card in cards:
        row = topics.setdefault(card["topic"], {"topic": card["topic"], "cards": 0, "due": 0, "struggles": 0})
        row["cards"] += 1
        row["due"] += card["due"] <= t_iso
    for topic, n in mem_topics.items():
        row = topics.setdefault(topic, {"topic": topic, "cards": 0, "due": 0, "struggles": 0})
        row["struggles"] += n
    topic_list = sorted(topics.values(), key=lambda r: (-r["struggles"], -r["due"], -r["cards"], r["topic"]))[:8]
    for row in topic_list:
        row["weak"] = row["topic"] in weak

    return {
        "deck": deck,
        "week": week,
        "week_total": week_total,
        "recall_rate": recall_rate,
        "streak": _streak({log["day"] for log in logs}, t),
        "total_reviews": len(logs),
        "topics": topic_list,
        "struggles": by_type,
        "recent": recent,
        "weak": weak,
        "focus_due": focus_due,
        "empty": not cards and not mem_topics and not logs,
    }
