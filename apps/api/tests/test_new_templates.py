import math

import pytest

from schemas.scene import Scene
from tools.physics import G, expected
from tools.scene_utils import SPECS, normalize


def test_spring_mass_period_is_textbook_and_ignores_amplitude():
    t, label, unit = expected("spring_mass", {"mass_kg": 2.0, "spring_k": 50.0, "amplitude_m": 0.1})
    assert t == pytest.approx(2 * math.pi * math.sqrt(2 / 50), rel=1e-9)
    assert (label, unit) == ("Period", "s")
    assert expected("spring_mass", {"mass_kg": 2.0, "spring_k": 50.0, "amplitude_m": 0.9})[0] == pytest.approx(t)


def test_spring_mass_scaling():
    base = expected("spring_mass", {"mass_kg": 1, "spring_k": 100})[0]
    assert expected("spring_mass", {"mass_kg": 4, "spring_k": 100})[0] == pytest.approx(2 * base)   # 4× mass, 2× period
    assert expected("spring_mass", {"mass_kg": 1, "spring_k": 400})[0] == pytest.approx(base / 2)


def test_atwood_textbook_and_symmetry():
    a, label, unit = expected("atwood", {"m1_kg": 3.0, "m2_kg": 1.0})
    assert a == pytest.approx(0.5 * G) and (label, unit) == ("Acceleration", "m/s²")
    assert expected("atwood", {"m1_kg": 1.0, "m2_kg": 3.0})[0] == pytest.approx(a)       # which side is heavier does not matter
    assert expected("atwood", {"m1_kg": 2.0, "m2_kg": 2.0})[0] == pytest.approx(0.0)
    assert expected("atwood", {"m1_kg": 6.0, "m2_kg": 2.0})[0] == pytest.approx(expected("atwood", {"m1_kg": 3.0, "m2_kg": 1.0})[0] * 1)  # doubling both masses changes nothing


def test_missing_parameter_raises_keyerror():
    with pytest.raises(KeyError):
        expected("atwood", {"m1_kg": 1.0})
    with pytest.raises(KeyError):
        expected("lens", {})


def test_old_templates_unchanged():
    assert expected("block_on_incline", {"angle_deg": 30, "friction_mu": 0.2})[0] == pytest.approx(G * (0.5 - 0.2 * math.cos(math.radians(30))))
    assert expected("projectile", {"speed_mps": 20, "angle_deg": 45, "height_m": 0})[0] == pytest.approx(400 / G, rel=1e-6)


def scene(template, **objs):
    return {"template": template, "objects": [{"id": k, "type": k, "params": v} for k, v in objs.items()]}


def test_normalize_spring_mass_complete_and_missing():
    ok = normalize(scene("spring_mass", block={"mass_kg": 2}, spring={"spring_k": 80, "amplitude_m": 0.2}))
    assert ok["missing"] == [] and ok["values"] == {"mass_kg": 2, "spring_k": 80, "amplitude_m": 0.2}
    part = normalize(scene("spring_mass", block={"mass_kg": 2}))
    assert set(part["missing"]) == {"spring_k", "amplitude_m"} and part["values"]["spring_k"] == SPECS["spring_mass"]["spring_k"][0]


def test_normalize_atwood_text_values_and_out_of_range():
    ok = normalize(scene("atwood", mass1={"m1_kg": "3 kg"}, mass2={"m2_kg": 2}))
    assert ok["missing"] == [] and ok["values"] == {"m1_kg": 3.0, "m2_kg": 2.0}
    bad = normalize(scene("atwood", mass1={"m1_kg": 3}, mass2={"m2_kg": 5000}))
    assert bad["missing"] == ["m2_kg"]


def test_scene_schema_accepts_new_templates():
    for t in ("spring_mass", "atwood"):
        assert Scene.model_validate({"template": t}).template == t


def test_every_spec_has_an_expected_formula():
    for t, spec in SPECS.items():
        vals = {k: d for k, (d, lo, hi) in spec.items()}
        val, label, unit = expected(t, vals)
        assert math.isfinite(val) and val >= 0 and label and unit
