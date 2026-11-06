import importlib

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

import ratelimit


def make(per_minute=3, per_day=5):
    importlib.reload(ratelimit)
    ratelimit.PER_MINUTE, ratelimit.PER_DAY = per_minute, per_day
    app = FastAPI()
    app.middleware("http")(ratelimit.limit_uploads)
    app.add_middleware(CORSMiddleware, allow_origins=["https://demo.example"], allow_methods=["*"], allow_headers=["*"])

    @app.post("/up")
    async def up(file: UploadFile = File(...)):
        return {"ok": True}

    @app.post("/json")
    def j(body: dict):
        return {"ok": True}

    @app.get("/health")
    def h():
        return {"ok": True}
    return TestClient(app)


def upload(c, ip="1.1.1.1"):
    return c.post("/up", files={"file": ("a.png", b"x", "image/png")}, headers={"x-forwarded-for": ip, "origin": "https://demo.example"})


def test_uploads_are_limited_per_minute_and_cors_headers_survive():
    c = make()
    assert [upload(c).status_code for _ in range(3)] == [200, 200, 200]
    r = upload(c)
    assert r.status_code == 429 and "wait a minute" in r.json()["detail"]
    assert r.headers["access-control-allow-origin"] == "https://demo.example"      # the browser can read the message


def test_each_visitor_has_their_own_allowance():
    c = make()
    for _ in range(3):
        upload(c, "1.1.1.1")
    assert upload(c, "1.1.1.1").status_code == 429 and upload(c, "2.2.2.2").status_code == 200


def test_json_posts_and_gets_are_not_counted():
    c = make(per_minute=1)
    for _ in range(10):
        assert c.post("/json", json={}, headers={"x-forwarded-for": "3.3.3.3"}).status_code == 200
        assert c.get("/health", headers={"x-forwarded-for": "3.3.3.3"}).status_code == 200
    assert upload(c, "3.3.3.3").status_code == 200


def test_daily_limit(monkeypatch):
    c = make(per_minute=100, per_day=4)
    assert all(upload(c, "4.4.4.4").status_code == 200 for _ in range(4))
    r = upload(c, "4.4.4.4")
    assert r.status_code == 429 and "tomorrow" in r.json()["detail"]
