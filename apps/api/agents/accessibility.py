
import json
import os
import re
import time
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from tools.chart_facts import chart_facts
from tools.speech_math import latex_to_speech

DESCRIBE_PROMPT = """You are describing an educational image for a student who cannot see it.
Return ONLY a JSON object, no prose, no markdown fences.

{
  "kind": "diagram" | "chart" | "equation" | "text_page" | "photo" | "other",
  "summary": "ONE sentence saying what this image is",
  "detail": "3 to 6 sentences describing the structure and relationships, in reading order (top to bottom, left to right)",
  "visible_text": ["every label, number and unit written in the image, exactly as shown"],
  "equations": ["each equation in the image as LaTeX"],
  "chart": null, or for charts and graphs only:
    {"type": "bar" | "line" | "pie" | "scatter" | "other", "x_label": "", "y_label": "", "unit": "",
     "estimated": true if you had to read values off the axis by eye, else false,
     "points": [{"x": "category or x value", "y": number}]  (at most 12 points)}
}

Rules:
- Describe ONLY what is visible. No outside knowledge, no causes, no values that are not shown.
- Never guess a number. If something is unreadable, say it is unreadable.
- Use "chart": null for anything that is not a chart or graph."""

QA_PROMPT = """You are a strict fact-checker. Below is a description of the attached image, written for a blind student.
List every statement in the description that the image does NOT clearly support: invented objects, wrong values,
wrong relationships, or outside facts presented as if visible.
Return ONLY a JSON object: {"unsupported": [{"claim": "...", "reason": "..."}], "verdict": "pass" or "flag"}.
If everything is supported, return an empty list and "pass".

DESCRIPTION:
"""

PLANTED_CLAIM = "A small red car is parked in the bottom right corner of the image."


class ChartPoint(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    x: str
    y: float


class Chart(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    type: str = "other"
    x_label: str = ""
    y_label: str = ""
    unit: str = ""
    estimated: bool = True
    points: list[ChartPoint] = Field(default_factory=list)


class Described(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    kind: str = "other"
    summary: str
    detail: str = ""
    visible_text: list[str] = Field(default_factory=list)
    equations: list[str] = Field(default_factory=list)
    chart: Optional[Chart] = None


def _json(raw: str) -> dict:
    a, b = raw.find("{"), raw.rfind("}")
    if a == -1 or b == -1:
        raise ValueError("no JSON object found")
    return json.loads(raw[a:b + 1])


def describe(img: bytes, provider, trace: list, max_retries: int = 1) -> dict:
    prompt = DESCRIBE_PROMPT
    tokens = int(os.getenv("ACCESS_MAX_TOKENS", "750"))
    for attempt in range(max_retries + 1):
        t0 = time.perf_counter()
        raw = provider.complete(prompt, img, max_tokens=tokens)
        ms = round((time.perf_counter() - t0) * 1000)
        step = f"describe (attempt {attempt + 1})"
        try:
            doc = Described.model_validate(_json(raw))
            trace.append({"step": step, "status": "ok", "ms": ms})
            return doc.model_dump()
        except (ValueError, ValidationError) as e:
            trace.append({"step": step, "status": "invalid", "detail": str(e)[:160], "ms": ms})
            prompt = DESCRIBE_PROMPT + f"\n\nYour previous answer was invalid ({str(e)[:200]}). Return corrected JSON only."
    raise RuntimeError("Could not produce a valid description")


_NUM = re.compile(r"\d+(?:\.\d+)?")


def ungrounded_numbers(text: str, visible: list[str]) -> list[str]:
    """Numbers in the written description that never appear in the image's own text (single digits are ignored)."""
    seen = set(_NUM.findall(" ".join(visible)))
    seen |= {str(float(x)).rstrip("0").rstrip(".") for x in seen}
    bad: list[str] = []
    for n in _NUM.findall(text):
        if n in seen:
            continue
        if "." not in n and int(n) <= 10:
            continue
        if n not in bad:
            bad.append(n)
    return bad


def qa_check(img: bytes, provider, text: str, trace: list) -> dict:
    t0 = time.perf_counter()
    try:
        raw = provider.complete(QA_PROMPT + text, img, max_tokens=int(os.getenv("QA_MAX_TOKENS", "300")))
        data = _json(raw)
        items = [u for u in data.get("unsupported", []) if isinstance(u, dict)]
        verdict = "flag" if items else "pass"
        trace.append({"step": "QA review", "status": "ok" if verdict == "pass" else "issues",
                      "detail": "no unsupported claims" if verdict == "pass" else f"{len(items)} unsupported claim(s)",
                      "ms": round((time.perf_counter() - t0) * 1000)})
        return {"status": "ok", "verdict": verdict, "unsupported": items}
    except Exception as e:  # a QA failure must never be reported as a pass
        trace.append({"step": "QA review", "status": "failed", "detail": str(e)[:160],
                      "ms": round((time.perf_counter() - t0) * 1000)})
        return {"status": "failed", "verdict": "unchecked", "unsupported": []}


def _fmt_num(v: float) -> str:
    return f"{v:.2f}".rstrip("0").rstrip(".")


def _values(doc: dict, chart_lines: list[str]) -> list[str]:
    vals = [t for t in doc["visible_text"] if re.search(r"\d", t)]
    return vals + chart_lines


def make_accessible(img: bytes, provider, described: Optional[dict] = None, plant: bool = False) -> dict:
    trace: list = []
    if described is None:
        described = describe(img, provider, trace)
    else:
        trace.append({"step": "describe", "status": "info", "detail": "description loaded from cache"})
    doc = json.loads(json.dumps(described))  # work on a copy, the original stays cacheable

    if plant:
        doc["detail"] = (doc["detail"] + " " + PLANTED_CLAIM).strip()
        trace.append({"step": "test mode", "status": "info", "detail": "a false sentence was planted to test the QA agent"})

    # 1) equations: LaTeX -> spoken English (rule-based)
    equations = [{"latex": e, "spoken": latex_to_speech(e)} for e in doc["equations"]]
    if equations:
        trace.append({"step": "speech-math", "status": "ok", "detail": f"{len(equations)} equation(s) converted by rules, no LLM"})

    # 2) charts: facts computed from the extracted data points
    chart = None
    chart_lines: list[str] = []
    if doc["chart"] and doc["chart"]["points"]:
        c = doc["chart"]
        pts = [(p["x"], p["y"]) for p in c["points"]]
        facts = chart_facts(pts, c["type"], c["y_label"], c["unit"])
        chart_lines = [f"{x}: {_fmt_num(y)} {c['unit']}".strip() for x, y in pts]
        chart = {**c, "facts": facts}
        note = "values read by eye, so treat them as approximate" if c["estimated"] else "values read from labels"
        trace.append({"step": "chart facts", "status": "ok",
                      "detail": f"{len(pts)} points; statistics computed in Python ({note})"})

    # 3) independent QA review of the model-written sentences
    written = (doc["summary"] + " " + doc["detail"]).strip()
    qa = qa_check(img, provider, written, trace)

    # 4) deterministic number grounding
    visible = doc["visible_text"] + doc["equations"]
    bad = ungrounded_numbers(written, visible)
    trace.append({"step": "number check", "status": "ok" if not bad else "issues",
                  "detail": "every number in the description appears in the image text" if not bad
                  else "not found in the image text: " + ", ".join(bad)})
    qa["ungrounded_numbers"] = bad

    values = _values(doc, chart_lines)
    spoken_eq = [f"Equation: {e['spoken']}." for e in equations]
    speech = {
        "short": doc["summary"],
        "standard": written,
        "full": " ".join([written]
                         + ([("Values shown: " + "; ".join(values) + ".")] if values else [])
                         + spoken_eq + (chart["facts"] if chart else [])),
    }
    return {
        "kind": doc["kind"],
        "layers": {"summary": doc["summary"], "detail": doc["detail"], "values": values},
        "equations": equations,
        "chart": chart,
        "speech": speech,
        "qa": qa,
        "trace": trace,
        "described": described,
    }