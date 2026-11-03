from dotenv import load_dotenv
from openai import RateLimitError

load_dotenv()

import os
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from providers import get_provider
from agents.perception import perceive
from tools.preprocess import preprocess
from tools import cache

app = FastAPI(title="Prism API")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000"],
                   allow_methods=["*"], allow_headers=["*"])

ALLOWED = {"image/jpeg", "image/png", "image/webp"}
MAX_BYTES = 8 * 1024 * 1024

@app.get("/health")
def health():
    return {"status": "ok", "provider": os.getenv("LLM_PROVIDER", "groq")}

@app.post("/perceive")
async def perceive_endpoint(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED:
        raise HTTPException(415, "Upload a JPEG, PNG, or WebP image.")
    raw = await file.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Image too large (max 8 MB).")
    try:
        img = preprocess(raw)
    except Exception:
        raise HTTPException(400, "Could not read that image.")
    try:
        scene, trace = perceive(img, get_provider())
    except RateLimitError:
        raise HTTPException(429, "The free model's rate limit was reached. Wait about a minute and try again.")
    except RuntimeError as e:
        raise HTTPException(502, str(e))

    name = os.getenv("LLM_PROVIDER", "groq")
    k = cache.key(img, name)
    if (hit := cache.get(k)):
        return {**hit, "cached": True}

    try:
        scene, trace = perceive(img, get_provider())
    except RuntimeError as e:
        raise HTTPException(502, str(e))
    result = {"scene": scene.model_dump(), "trace": trace, "provider": name}
    cache.put(k, result)
    return {**result, "cached": False}

