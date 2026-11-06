"""Deterministic router: which module should the student see first? No LLM call."""
import re

BOARD = re.compile(r"\b(whiteboard|blackboard|chalkboard|board|notes|handwritten|lecture|slides?|worksheet)\b", re.I)


def route(scene: dict, simulation) -> dict:
    text = f"{scene.get('diagram_type', '')} {scene.get('summary', '')}"
    available = (["simulate"] if simulation else []) + ["accessible", "study"]
    if simulation:
        primary, reason = "simulate", "a verified simulation template matches this diagram"
    elif BOARD.search(text):
        primary, reason = "study", "this looks like notes or a board, so revision material fits best"
    else:
        primary, reason = "accessible", "no simulation exists for this type of diagram yet"
    return {"primary": primary, "available": available, "reason": reason}