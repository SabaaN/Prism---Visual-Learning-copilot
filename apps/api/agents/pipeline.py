import json, time
from agents.perception import perceive
from tools.scene_utils import normalize

def _reread(img: bytes, provider, scene: dict, fields: list[str]) -> dict:
    t0 = time.perf_counter()
    prompt = (
        "Look at this physics diagram again. Return ONLY a JSON object with exactly these keys: "
        f"{fields}. Give each value as a number in SI units (mass_kg, m1_kg and m2_kg in kg, angle_deg and "
        "start_angle_deg in degrees, length_m, height_m and amplitude_m in metres, speed_mps in m/s, "
        "spring_k in N/m, friction_mu dimensionless) ONLY if it is clearly written in the image. "
        "If it is not shown, use null. Never guess."
    )
    step = {"step": "targeted re-read", "status": "ok"}
    try:
        raw = provider.complete(prompt, img, max_tokens=200)
        data = json.loads(raw[raw.find("{"): raw.rfind("}") + 1])
        found = {k: v for k, v in data.items() if k in fields and isinstance(v, (int, float))}
        if found:
            scene["objects"].append({"id": "reread", "type": "reread", "params": found})
        step["detail"] = f"recovered {sorted(found)}" if found else "nothing new found in the image"
    except Exception as e:                    # includes rate limits: the flow continues without it
        step.update(status="failed", detail=str(e)[:160])
    step["ms"] = round((time.perf_counter() - t0) * 1000)
    return step

def analyze(img: bytes, provider):
    scene, trace = perceive(img, provider)
    scene = scene.model_dump()
    sim = normalize(scene)
    if sim is None:
        trace.append({"step": "route", "status": "info",
                      "detail": "no verified simulation template, description only"})
        return scene, trace
    if not sim["missing"]:
        trace.append({"step": "check values", "status": "ok", "detail": "all values present and plausible"})
        return scene, trace
    trace.append({"step": "check values", "status": "issues",
                  "detail": "missing or implausible: " + ", ".join(sim["missing"])})
    trace.append(_reread(img, provider, scene, sim["missing"]))
    left = normalize(scene)["missing"]
    trace.append({"step": "re-check values", "status": "ok" if not left else "issues",
                  "detail": "all resolved" if not left else "still needs the student: " + ", ".join(left)})
    return scene, trace
