import json
from pydantic import ValidationError
from schemas.scene import Scene

PROMPT = """You are a physics diagram reader. Look at the image and return ONLY a JSON object, no prose, no markdown.

Schema:
{
  "domain": "mechanics" | "other",
  "template": "block_on_incline" | "pendulum" | "projectile" | "unknown",
  "objects": [{"id": str, "type": str, "params": {name: number}}],
  "labels": [every text label or value visible in the image, as strings],
  "confidence": number between 0 and 1,
  "uncertain_fields": [names of parameters you could not read clearly],
  "diagram_type": short name of what kind of diagram this is,
  "summary": one sentence describing what the image shows,
}

Templates and their required params:
- block_on_incline: objects "block" {mass_kg} and "incline" {angle_deg, friction_mu}
- pendulum: objects "bob" {mass_kg} and "string" {length_m, start_angle_deg}
- projectile: object "projectile" {speed_mps, angle_deg, height_m}

Rules:
- Use SI units. Convert if the image uses other units.
- If a value is not shown in the image, OMIT it from params and list its name in uncertain_fields. Never invent values.
- - If the image is not one of the supported templates, use template "unknown" but still fill in diagram_type, summary, labels, and objects as best you can. Confidence reflects how well you understood the image, not whether it is supported.
- Be honest about confidence."""

def _parse(raw: str) -> dict:
    start, end = raw.find("{"), raw.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("no JSON object found")
    return json.loads(raw[start:end + 1])

def perceive(image_bytes: bytes, provider, max_retries: int = 2):
    trace, prompt = [], PROMPT
    for attempt in range(max_retries + 1):
        raw = provider.complete(prompt, image_bytes)
        try:
            scene = Scene.model_validate(_parse(raw))
            trace.append({"attempt": attempt + 1, "status": "ok"})
            return scene, trace
        except (ValueError, ValidationError) as e:
            trace.append({"attempt": attempt + 1, "status": "invalid", "error": str(e)[:300]})
            prompt = PROMPT + f"\n\nYour previous answer was invalid: {str(e)[:300]}\nReturn corrected JSON only."
    raise RuntimeError(f"Perception failed after {max_retries + 1} attempts: {trace}")