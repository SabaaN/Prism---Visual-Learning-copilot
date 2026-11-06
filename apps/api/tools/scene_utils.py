import math, re

# template -> {param: (default, min plausible, max plausible)}
SPECS = {
    "block_on_incline": {"mass_kg": (5.0, 0.1, 100.0), "angle_deg": (30.0, 1.0, 89.0), "friction_mu": (0.2, 0.0, 2.0)},
    "pendulum": {"mass_kg": (1.0, 0.05, 50.0), "length_m": (1.0, 0.1, 10.0), "start_angle_deg": (20.0, 1.0, 89.0)},
    "projectile": {"speed_mps": (20.0, 1.0, 100.0), "angle_deg": (45.0, 1.0, 89.0), "height_m": (0.0, 0.0, 100.0)},
    "spring_mass": {"mass_kg": (1.0, 0.05, 50.0), "spring_k": (50.0, 1.0, 1000.0), "amplitude_m": (0.1, 0.01, 1.0)},
    "atwood": {"m1_kg": (3.0, 0.1, 50.0), "m2_kg": (2.0, 0.1, 50.0)},
}


def to_number(v):
    if isinstance(v, (int, float)):
        return float(v) if math.isfinite(v) else None
    m = re.search(r"-?\d+(?:\.\d+)?", str(v))
    return float(m.group()) if m else None


def flatten(scene: dict) -> dict:
    flat = {}
    for o in scene.get("objects", []):
        flat.update(o.get("params", {}))    # later objects override earlier ones
    return flat


def normalize(scene: dict):
    spec = SPECS.get(scene.get("template"))
    if not spec:
        return None                          # no simulation for this diagram type
    flat = flatten(scene)
    values, missing = {}, []
    for k, (default, lo, hi) in spec.items():
        v = to_number(flat.get(k))
        if v is None or not (lo <= v <= hi):
            missing.append(k)
            values[k] = default              # placeholder, the student confirms it
        else:
            values[k] = v
    return {"template": scene["template"], "values": values, "missing": missing}
