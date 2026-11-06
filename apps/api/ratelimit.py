"""Per-visitor limits on the requests that cost money: every image upload (perceive, study, accessibility, chat).

Uploads are recognised by their content type, so new upload endpoints are covered automatically.
Install it BEFORE the CORS middleware so that CORS headers are also added to the 429 reply:

    from ratelimit import limit_uploads
    app.middleware("http")(limit_uploads)
    app.add_middleware(CORSMiddleware, ...)
"""
import os
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse

PER_MINUTE = int(os.getenv("RATE_PER_MINUTE", "12"))
PER_DAY = int(os.getenv("RATE_PER_DAY", "250"))
_hits: dict[str, deque] = defaultdict(deque)


def _client(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")            # set by Render, Railway and most proxies
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown")


def _allow(ip: str, now: float) -> str | None:
    q = _hits[ip]
    while q and now - q[0] > 86400:
        q.popleft()
    if len(q) >= PER_DAY:
        return "Daily limit reached for this demo. Please try again tomorrow."
    if sum(1 for t in q if now - t < 60) >= PER_MINUTE:
        return "Too many requests. Please wait a minute and try again."
    q.append(now)
    if len(_hits) > 5000:                                    # forget visitors who have gone quiet
        for k in [k for k, v in _hits.items() if not v or now - v[-1] > 86400]:
            _hits.pop(k, None)
    return None


async def limit_uploads(request: Request, call_next):
    if request.method == "POST" and request.headers.get("content-type", "").startswith("multipart/form-data"):
        why = _allow(_client(request), time.time())
        if why:
            return JSONResponse({"detail": why}, status_code=429)
    return await call_next(request)
