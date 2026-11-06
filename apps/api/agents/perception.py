import json
import os
import time

from pydantic import ValidationError

from schemas.scene import Scene

PROMPT = """You are a diagram reader. Look at the image and return ONLY one compact JSON object, no prose, no markdown.
Keys, in this order:
{
  "diagram_type": short name, e.g. "free body diagram", "bar chart", "cell diagram", "handwritten notes", "whiteboard notes",
  "summary": ONE short sentence saying what the image shows,
  "domain": "mechanics" | "other",
  "template": "block_on_incline" | "pendulum" | "projectile" | "spring_mass" | "atwood" | "unknown",
  "objects": [{"id": str, "type": str, "params": {name: number}}],
  "labels": [at most 10 short strings: headings, symbols and values visible in the image],
  "confidence": number between 0 and 1,
  "uncertain_fields": [names of parameters you could not read clearly]
}

Templates and their required params:
- block_on_incline: objects "block" {mass_kg} and "incline" {angle_deg, friction_mu}
- pendulum: objects "bob" {mass_kg} and "string" {length_m, start_angle_deg}
- projectile: object "projectile" {speed_mps, angle_deg, height_m}
- spring_mass: objects "block" {mass_kg} and "spring" {spring_k in N/m, amplitude_m = how far it is pulled from rest, in metres}
- atwood: two masses hanging over one pulley, objects "mass1" {m1_kg} and "mass2" {m2_kg}

Rules:
- Be brief. NEVER transcribe a whole page: for text-heavy images list only the main headings in "labels".
- Use SI units. Convert if the image uses other units.
- If a value is not shown in the image, OMIT it from params and list its name in uncertain_fields. Never invent values.
- If the image is not one of the supported templates, use template "unknown", but still fill in diagram_type, summary and labels. Confidence reflects how well you understood the image, not whether it is supported.
- Be honest about confidence."""


def _repair(s: str) -> str:
    """Close a JSON object that was cut off mid-way: drop the unfinished tail, then close open brackets."""
    stack, in_str, esc = [], False, False
    cut, closers = None, ""
    for i, ch in enumerate(s):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch in "{[":
            stack.append("}" if ch == "{" else "]")
        elif ch in "}]":
            if stack:
                stack.pop()
        elif ch == ",":
            cut, closers = i, "".join(reversed(stack))
    if not stack:
        return s
    if cut is None:
        raise ValueError("reply was cut off before any complete field")
    return s[:cut] + closers


def _parse(raw: str):
    """Return (dict, was_repaired)."""
    start = raw.find("{")
    if start == -1:
        raise ValueError("no JSON object found")
    end = raw.rfind("}")
    body = raw[start:end + 1] if end > start else raw[start:]
    try:
        return json.loads(body), False
    except json.JSONDecodeError:
        return json.loads(_repair(raw[start:])), True


def perceive(image_bytes: bytes, provider, max_retries: int = 1):
    trace, prompt = [], PROMPT
    tokens = int(os.getenv("PERCEIVE_MAX_TOKENS", "800"))
    for attempt in range(max_retries + 1):
        t0 = time.perf_counter()
        raw = provider.complete(prompt, image_bytes, max_tokens=tokens)
        ms = round((time.perf_counter() - t0) * 1000)
        name = f"perceive (attempt {attempt + 1})"
        try:
            data, repaired = _parse(raw)
            if repaired:                      # a cut-off reply is never fully trusted
                data["confidence"] = min(float(data.get("confidence", 0.3) or 0.3), 0.5)
            scene = Scene.model_validate(data)
            entry = {"step": name, "status": "issues" if repaired else "ok", "ms": ms}
            if repaired:
                entry["detail"] = "the reply was cut off, so a partial result was recovered"
            trace.append(entry)
            return scene, trace
        except (ValueError, ValidationError) as e:
            trace.append({"step": name, "status": "invalid", "detail": str(e)[:200], "ms": ms})
            prompt = PROMPT + f"\n\nYour previous answer was invalid: {str(e)[:300]}\nReturn corrected, SHORTER JSON only."
    raise RuntimeError(f"Perception failed after {max_retries + 1} attempts: {trace}")
