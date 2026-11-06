from dotenv import load_dotenv
load_dotenv()

import hashlib
import os
from typing import Literal
import json

from fastapi import FastAPI, File, HTTPException, Query, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from openai import RateLimitError
from pydantic import BaseModel, Field

from agents.accessibility import make_accessible
from agents.pipeline import analyze
from agents.router import route
from agents import chat as chat_agent
from agents.study import adapt, make_study
from providers import get_provider
from tools import cache, store
from tools.physics import expected
from tools.preprocess import preprocess
from ratelimit import limit_uploads
from tools.scene_utils import normalize


app = FastAPI(title="Prism API")

ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.middleware("http")(limit_uploads)
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["*"], allow_headers=["*"])

ALLOWED = {"image/jpeg", "image/png", "image/webp"}
MAX_BYTES = 8 * 1024 * 1024
RATE_MSG = "The free model's rate limit was reached. Wait about a minute and try again."


def provider_name() -> str:
    return os.getenv("LLM_PROVIDER", "groq")


async def load_image(file: UploadFile) -> bytes:
    if file.content_type not in ALLOWED:
        raise HTTPException(415, "Upload a JPEG, PNG, or WebP image.")
    raw = await file.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Image too large (max 8 MB).")
    try:
        return preprocess(raw)
    except Exception:
        raise HTTPException(400, "Could not read that image.")


@app.get("/health")
def health():
    return {"status": "ok", "provider": provider_name()}


# ---------------- perception + routing ----------------
@app.post("/perceive")
async def perceive_endpoint(file: UploadFile = File(...)):
    img = await load_image(file)
    name = provider_name()
    k = cache.key(img, name)
    result = cache.get(k)
    cached = result is not None
    if result is None:
        try:
            scene, trace = analyze(img, get_provider())
        except RateLimitError:
            raise HTTPException(429, RATE_MSG)
        except RuntimeError as e:
            raise HTTPException(502, str(e))
        result = {"scene": scene, "trace": trace, "provider": name, "simulation": normalize(scene)}
        cache.put(k, result)
    return {**result, "route": route(result["scene"], result.get("simulation")), "cached": cached}


# ---------------- accessibility ----------------
@app.post("/accessible")
async def accessible_endpoint(file: UploadFile = File(...), plant: bool = False):
    img = await load_image(file)
    name = provider_name()
    k_full, k_desc = cache.key(img, name, "acc"), cache.key(img, name, "accdesc")
    if not plant and (hit := cache.get(k_full)):
        return {**hit, "cached": True}
    try:
        result = make_accessible(img, get_provider(), described=cache.get(k_desc), plant=plant)
    except RateLimitError:
        raise HTTPException(429, RATE_MSG)
    except RuntimeError as e:
        raise HTTPException(502, str(e))
    cache.put(k_desc, result.pop("described"))
    result["provider"] = name
    if not plant:
        cache.put(k_full, result)
    return {**result, "cached": False}


# ---------------- study pack ----------------
@app.post("/study")
async def study_endpoint(file: UploadFile = File(...), student_id: str = Query(..., pattern=store.SID_PATTERN)):
    img = await load_image(file)
    name = provider_name()
    weak = store.weak_topics(student_id, 3)
    digest = hashlib.md5(",".join(sorted(weak)).encode()).hexdigest()[:6] if weak else ""
    k = cache.key(img, name, "study" + digest)       # a changed memory means a fresh, adapted pack
    pack = cache.get(k)
    cached = pack is not None
    if pack is None:
        try:
            pack = make_study(img, get_provider(), weak)
        except RateLimitError:
            raise HTTPException(429, RATE_MSG)
        except RuntimeError as e:
            raise HTTPException(502, str(e))
        cache.put(k, pack)
    added = store.add_cards(student_id, pack["flashcards"])
    return {**adapt(pack, weak), "weak_topics": weak, "deck_added": added, "provider": name, "cached": cached}

@app.post("/chat")
async def chat_endpoint(student_id: str = Query(..., pattern=store.SID_PATTERN),
                        message: str = Form(..., max_length=2000),
                        history: str = Form("[]"),
                        file: UploadFile | None = File(None)):
    img = await load_image(file) if file is not None else None
    try:
        hist = json.loads(history)
        hist = hist if isinstance(hist, list) else []
    except ValueError:
        hist = []
    hist = [h for h in hist if isinstance(h, dict)][-6:]
    provider = get_provider()
    try:
        items = chat_agent.gather(img, provider_name(), student_id, cache=cache, store=store, analyze=analyze,
                                  provider=provider, normalize=normalize, expected_fn=expected)
        return chat_agent.ask(message, hist, items, provider)
    except RateLimitError:
        raise HTTPException(429, RATE_MSG)


class ReviewReq(BaseModel):
    student_id: str = Field(pattern=store.SID_PATTERN)
    card_id: int
    grade: Literal["again", "hard", "good", "easy"]


@app.get("/review/due")
def review_due(student_id: str = Query(..., pattern=store.SID_PATTERN)):
    return {"due": store.due_cards(student_id), "stats": store.deck_stats(student_id)}


@app.post("/review")
def review(req: ReviewReq):
    res = store.review_card(req.student_id, req.card_id, req.grade)
    if res is None:
        raise HTTPException(404, "Card not found.")
    return res


# ---------------- student memory ----------------
class EventReq(BaseModel):
    student_id: str = Field(pattern=store.SID_PATTERN)
    topic: str = Field(min_length=1, max_length=60)
    error_type: Literal["wrong_prediction", "quiz_miss", "recall_fail"]


@app.post("/memory/event")
def memory_event(req: EventReq):
    store.record_event(req.student_id, req.topic, req.error_type)
    return {"ok": True}


@app.get("/memory")
def memory(student_id: str = Query(..., pattern=store.SID_PATTERN)):
    return {"rows": store.memory_rows(student_id), "weak": store.weak_topics(student_id, 3)}

@app.get("/progress")
def progress(student_id: str = Query(..., pattern=store.SID_PATTERN)):
    return store.progress(student_id)

@app.delete("/student")
def delete_student(student_id: str = Query(..., pattern=store.SID_PATTERN)):
    store.delete_student(student_id)
    return {"deleted": True}


# ---------------- simulation verifier ----------------
class VerifyReq(BaseModel):
    template: Literal["block_on_incline", "pendulum", "projectile", "spring_mass", "atwood"]
    params: dict[str, float]
    simulated: float


@app.post("/verify")
def verify(req: VerifyReq):
    try:
        exp, label, unit = expected(req.template, req.params)
    except KeyError as e:
        raise HTTPException(422, f"missing parameter: {e}")
    err = abs(req.simulated - exp)
    tol = max(0.02, 0.02 * abs(exp))
    return {"label": label, "unit": unit, "expected": round(exp, 4), "simulated": round(req.simulated, 4),
            "abs_error": round(err, 4), "tolerance": round(tol, 4), "passed": err <= tol}