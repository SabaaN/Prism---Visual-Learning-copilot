import hashlib, json, os
from pathlib import Path

CACHE_DIR = Path(".cache")
PROMPT_VERSION = "v1"   # bump when you change the prompt

def key(image_bytes: bytes, provider: str) -> str:
    h = hashlib.sha256(image_bytes).hexdigest()[:24]
    return f"{provider}_{PROMPT_VERSION}_{h}"

def get(k: str):
    p = CACHE_DIR / f"{k}.json"
    return json.loads(p.read_text()) if p.exists() else None

def put(k: str, data: dict):
    CACHE_DIR.mkdir(exist_ok=True)
    (CACHE_DIR / f"{k}.json").write_text(json.dumps(data))