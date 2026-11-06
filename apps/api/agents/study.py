import hashlib
import json
import os
import random
import time

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from agents.accessibility import _json, ungrounded_numbers
from tools.topics import matches_weak, norm_topic

STUDY_PROMPT = """You are making revision material from a photo of a classroom board, a notes page or a textbook page.
Return ONLY a JSON object, no prose, no markdown fences:
{
  "title": "short title",
  "notes": ["at most 6 concise bullet points; write math as LaTeX between single dollar signs, e.g. $F=ma$"],
  "flashcards": [{"q": "...", "a": "...", "topic": "1-3 word topic"}],
  "questions": [{"q": "...", "options": ["...", "...", "...", "..."], "answer": 0, "explanation": "one sentence", "topic": "1-3 word topic"}],
  "visible_text": ["key words, numbers and formulas written in the image, at most 12"]
}
Limits: at most 5 flashcards and 3 questions.
Rules:
- Use ONLY content that is visible in the image. Do not add outside facts.
- Each question needs exactly 4 distinct options and exactly one correct option; "answer" is its 0-based index.
- Keep every string short."""


class RawPack(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    title: str = "Study pack"
    notes: list[str] = Field(default_factory=list)
    flashcards: list[dict] = Field(default_factory=list)
    questions: list[dict] = Field(default_factory=list)
    visible_text: list[str] = Field(default_factory=list)


class Card(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    q: str
    a: str
    topic: str = "general"


class Question(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    q: str
    options: list[str]
    answer: int
    explanation: str = ""
    topic: str = "general"

    @field_validator("answer", mode="before")
    @classmethod
    def _answer(cls, v):
        if isinstance(v, str):
            t = v.strip().upper()
            if t in ("A", "B", "C", "D"):
                return "ABCD".index(t)
            if t.isdigit():
                return int(t)
        return v


def _shuffle(q: Question) -> Question:
    """Models love putting the right answer first. Shuffle deterministically, tracking the answer."""
    rng = random.Random(int(hashlib.md5(q.q.encode()).hexdigest(), 16))
    order = list(range(len(q.options)))
    rng.shuffle(order)
    return q.model_copy(update={"options": [q.options[i] for i in order], "answer": order.index(q.answer)})


def _clean_cards(items: list[dict]):
    out, seen, dropped = [], set(), 0
    for d in items:
        try:
            c = Card.model_validate(d)
        except ValidationError:
            dropped += 1
            continue
        q, a = c.q.strip(), c.a.strip()
        if not q or not a or q.lower() in seen:
            dropped += 1
            continue
        seen.add(q.lower())
        out.append({"q": q, "a": a, "topic": norm_topic(c.topic)})
    return out[:6], dropped


def _clean_questions(items: list[dict]):
    out, dropped = [], 0
    for d in items:
        try:
            q = Question.model_validate(d)
        except ValidationError:
            dropped += 1
            continue
        opts = [o.strip() for o in q.options]
        if (not q.q.strip() or len(opts) != 4 or any(not o for o in opts)
                or len({o.lower() for o in opts}) != 4 or not 0 <= q.answer < 4):
            dropped += 1
            continue
        q = _shuffle(q.model_copy(update={"q": q.q.strip(), "options": opts, "topic": norm_topic(q.topic)}))
        out.append(q.model_dump())
    return out[:4], dropped


def make_study(img: bytes, provider, weak=None, max_retries: int = 1) -> dict:
    trace: list = []
    prompt = STUDY_PROMPT
    if weak:
        prompt += (f"\n\nThe student has previously struggled with: {', '.join(weak)}. If any of these appear in the "
                   "image, make sure the notes explain them and include a question about them.")
    tokens = int(os.getenv("STUDY_MAX_TOKENS", "800"))
    raw_pack = None
    for attempt in range(max_retries + 1):
        t0 = time.perf_counter()
        raw = provider.complete(prompt, img, max_tokens=tokens)
        ms = round((time.perf_counter() - t0) * 1000)
        step = f"generate (attempt {attempt + 1})"
        try:
            raw_pack = RawPack.model_validate(_json(raw))
            trace.append({"step": step, "status": "ok", "ms": ms})
            break
        except (ValueError, ValidationError) as e:
            trace.append({"step": step, "status": "invalid", "detail": str(e)[:160], "ms": ms})
            prompt += f"\n\nYour previous answer was invalid ({str(e)[:200]}). Return corrected JSON only."
    if raw_pack is None:
        raise RuntimeError("Could not produce a valid study pack")

    notes = [n.strip() for n in raw_pack.notes if n.strip()][:8]
    cards, d1 = _clean_cards(raw_pack.flashcards)
    questions, d2 = _clean_questions(raw_pack.questions)
    if not (notes or cards or questions):
        raise RuntimeError("The image did not contain enough readable content for a study pack")
    trace.append({"step": "validate", "status": "ok" if d1 + d2 == 0 else "issues",
                  "detail": f"kept {len(cards)} flashcards and {len(questions)} questions"
                            + (f", dropped {d1 + d2} malformed item(s)" if d1 + d2 else "")})

    text = " ".join(notes + [c["q"] + " " + c["a"] for c in cards])
    bad = ungrounded_numbers(text, raw_pack.visible_text)
    trace.append({"step": "number check", "status": "ok" if not bad else "issues",
                  "detail": "numbers in notes and flashcards appear in the image" if not bad
                  else "not found in the image text: " + ", ".join(bad)})
    return {"title": raw_pack.title.strip() or "Study pack", "notes": notes, "flashcards": cards,
            "questions": questions, "qa": {"ungrounded_numbers": bad, "dropped": d1 + d2}, "trace": trace}


def adapt(pack: dict, weak: list[str]) -> dict:
    """Apply the student's memory: weak topics are flagged and moved to the front."""
    out = json.loads(json.dumps(pack))
    for key in ("flashcards", "questions"):
        for item in out[key]:
            item["focus"] = matches_weak(item["topic"], weak)
        out[key].sort(key=lambda it: not it["focus"])     # stable: keeps the original order otherwise
    return out