import re


def norm_topic(t) -> str:
    t = re.sub(r"\s+", " ", str(t or "")).strip().lower()[:60]
    return t or "general"


def matches_weak(topic: str, weak: list[str]) -> bool:
    t = norm_topic(topic)
    return any(w and (w in t or t in w) for w in (norm_topic(x) for x in weak))