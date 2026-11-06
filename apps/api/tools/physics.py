import sympy as sp

G = 9.81
_theta, _mu, _g = sp.symbols("theta mu g")
_A = _g * (sp.sin(_theta) - _mu * sp.cos(_theta))
_m, _k, _m1, _m2 = sp.symbols("m k m1 m2", positive=True)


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


def spring_mass_period(mass: float, k: float) -> float:
    """T = 2π√(m/k). It does not depend on the amplitude."""
    return float((2 * sp.pi * sp.sqrt(_m / _k)).subs({_m: mass, _k: k}).evalf())


def atwood_acceleration(m1: float, m2: float) -> float:
    """Ideal pulley and string: a = |m1 − m2| g / (m1 + m2)."""
    return float((sp.Abs(_m1 - _m2) * _g / (_m1 + _m2)).subs({_m1: m1, _m2: m2, _g: G}).evalf())


def expected(template: str, p: dict):
    if template == "block_on_incline":
        return incline_acceleration(p["angle_deg"], p["friction_mu"]), "Acceleration", "m/s²"
    if template == "pendulum":
        return pendulum_period(p["length_m"], p["start_angle_deg"]), "Period", "s"
    if template == "projectile":
        return projectile_range(p["speed_mps"], p["angle_deg"], p["height_m"]), "Range", "m"
    if template == "spring_mass":
        return spring_mass_period(p["mass_kg"], p["spring_k"]), "Period", "s"
    if template == "atwood":
        return atwood_acceleration(p["m1_kg"], p["m2_kg"]), "Acceleration", "m/s²"
    raise KeyError(template)
