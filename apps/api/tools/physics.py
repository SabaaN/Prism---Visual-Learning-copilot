import sympy as sp

G = 9.81
_theta, _mu, _g = sp.symbols("theta mu g")
_A = _g * (sp.sin(_theta) - _mu * sp.cos(_theta))

def incline_acceleration(angle_deg: float, mu: float) -> float:
    a = float(_A.subs({_theta: sp.pi * angle_deg / 180, _mu: mu, _g: G}))
    return max(a, 0.0)

def pendulum_period(length_m: float, start_angle_deg: float) -> float:
    th0 = sp.Float(start_angle_deg) * sp.pi / 180
    m = sp.sin(th0 / 2) ** 2                      # elliptic parameter m = k²
    return float((4 * sp.sqrt(sp.Float(length_m) / G) * sp.elliptic_k(m)).evalf())

def projectile_range(speed: float, angle_deg: float, height: float) -> float:
    th = sp.Float(angle_deg) * sp.pi / 180
    vx, vy = speed * sp.cos(th), speed * sp.sin(th)
    t = (vy + sp.sqrt(vy**2 + 2 * G * height)) / G
    return float((vx * t).evalf())

def expected(template: str, p: dict):
    if template == "block_on_incline":
        return incline_acceleration(p["angle_deg"], p["friction_mu"]), "Acceleration", "m/s²"
    if template == "pendulum":
        return pendulum_period(p["length_m"], p["start_angle_deg"]), "Period", "s"
    if template == "projectile":
        return projectile_range(p["speed_mps"], p["angle_deg"], p["height_m"]), "Range", "m"
    raise KeyError(template)