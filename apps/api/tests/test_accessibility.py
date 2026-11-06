import json

from agents.accessibility import make_accessible, ungrounded_numbers, PLANTED_CLAIM
from tools.chart_facts import chart_facts
from tools.speech_math import latex_to_speech


# ---------- speech-math ----------
def test_speech_basic():
    assert latex_to_speech(r"x^2 + 3x + 2") == "x squared plus 3 x plus 2"
    assert latex_to_speech(r"E = mc^2") == "E equals m c squared"
    assert latex_to_speech(r"F = -kx") == "F equals negative k x"
    assert latex_to_speech(r"\theta = 30^\circ") == "theta equals 30 degrees"


def test_speech_fractions_and_roots():
    assert latex_to_speech(r"\frac{1}{2}mv^2") == "1 over 2 m v squared"
    assert latex_to_speech(r"\frac{a+b}{c}") == "the fraction a plus b over c, end fraction"
    assert latex_to_speech(r"\sqrt{x^2+y^2}") == "the square root of x squared plus y squared, end root"
    assert latex_to_speech(r"\sqrt[3]{8} = 2") == "cube root of 8 equals 2"


def test_speech_physics_formula():
    assert latex_to_speech(r"a = g(\sin\theta - \mu\cos\theta)") == (
        "a equals g open parenthesis sine theta minus mu cosine theta close parenthesis")


def test_speech_calculus():
    assert latex_to_speech(r"\int_0^1 x\,dx") == "integral from 0 to 1 of x d x"
    assert latex_to_speech(r"\lim_{x \to 0} \frac{\sin x}{x} = 1") == (
        "limit as x goes to 0 of the fraction sine x over x, end fraction equals 1")


def test_speech_never_crashes_on_garbage():
    for s in ["", "\\", "{{{", "}}}", "^", "_", r"\frac{", r"\frac{1}", r"\sqrt[", "$$"]:
        assert isinstance(latex_to_speech(s), str)


# ---------- chart facts ----------
def test_chart_facts_line():
    pts = [("Jan", 10.0), ("Feb", 14.0), ("Mar", 12.0), ("Apr", 20.0)]
    facts = " ".join(chart_facts(pts, "line", "sales", "units"))
    assert "highest sales is 20 units at Apr" in facts
    assert "lowest sales is 10 units at Jan" in facts
    assert "rose by 10 units (100 percent)" in facts
    assert "rises 2 times and falls 1 time" in facts
    assert "largest increase is between Mar and Apr (plus 8 units)" in facts
    assert "largest drop is between Feb and Mar (minus 2 units)" in facts


def test_chart_facts_pie_and_empty():
    facts = chart_facts([("A", 30.0), ("B", 70.0)], "pie")
    assert "B is 70 percent of the total." in facts
    assert chart_facts([], "bar") == []


# ---------- number grounding ----------
def test_ungrounded_numbers():
    assert ungrounded_numbers("A 5 kg block on a 30 degree slope.", ["5 kg", "30°"]) == []
    assert ungrounded_numbers("A 45 kg block.", ["5 kg"]) == ["45"]
    assert ungrounded_numbers("Three arrows and 2 forces.", []) == []  # single digits are ignored


# ---------- full agent with a fake model ----------
class FakeProvider:
    def __init__(self, qa_reply):
        self.qa_reply = qa_reply
        self.calls = []

    def complete(self, prompt, image_bytes, mime="image/jpeg", max_tokens=None):
        self.calls.append(prompt[:20])
        if prompt.startswith("You are describing"):
            return json.dumps({
                "kind": "chart",
                "summary": "A line chart of monthly sales.",
                "detail": "Sales start at 10 units in January and reach 20 units in April.",
                "visible_text": ["Jan", "Feb", "Mar", "Apr", "Units", "10", "20"],
                "equations": [r"a = g(\sin\theta - \mu\cos\theta)"],
                "chart": {"type": "line", "x_label": "Month", "y_label": "sales", "unit": "units",
                          "estimated": True,
                          "points": [{"x": "Jan", "y": 10}, {"x": "Feb", "y": 14},
                                     {"x": "Mar", "y": 12}, {"x": "Apr", "y": 20}]},
            })
        return self.qa_reply(prompt)


def _qa_clean(_):
    return json.dumps({"unsupported": [], "verdict": "pass"})


def _qa_catches_car(prompt):
    if "red car" in prompt:
        return json.dumps({"unsupported": [{"claim": "A small red car is parked...", "reason": "no car in image"}],
                           "verdict": "flag"})
    return _qa_clean(prompt)


def test_agent_happy_path():
    res = make_accessible(b"img", FakeProvider(_qa_clean))
    assert res["layers"]["summary"].startswith("A line chart")
    assert "Jan: 10 units" in res["layers"]["values"]
    assert res["equations"][0]["spoken"].startswith("a equals g open parenthesis sine theta")
    assert res["chart"]["facts"], "chart facts must be computed"
    assert res["qa"]["verdict"] == "pass" and res["qa"]["ungrounded_numbers"] == []
    assert "Equation: a equals g" in res["speech"]["full"]
    assert res["speech"]["short"] == "A line chart of monthly sales."


def test_agent_planted_claim_is_flagged():
    res = make_accessible(b"img", FakeProvider(_qa_catches_car), plant=True)
    assert PLANTED_CLAIM in res["layers"]["detail"]
    assert res["qa"]["verdict"] == "flag" and len(res["qa"]["unsupported"]) == 1


def test_qa_failure_is_never_reported_as_pass():
    def boom(_):
        raise RuntimeError("rate limited")
    res = make_accessible(b"img", FakeProvider(boom))
    assert res["qa"]["status"] == "failed" and res["qa"]["verdict"] == "unchecked"


def test_describe_retries_on_bad_json():
    class Flaky(FakeProvider):
        n = 0

        def complete(self, prompt, image_bytes, mime="image/jpeg", max_tokens=None):
            if prompt.startswith("You are describing"):
                Flaky.n += 1
                if Flaky.n == 1:
                    return "sorry, here you go: not json"
            return super().complete(prompt, image_bytes, mime, max_tokens)

    res = make_accessible(b"img", Flaky(_qa_clean))
    steps = [t["step"] for t in res["trace"]]
    assert "describe (attempt 1)" in steps and "describe (attempt 2)" in steps


def test_cached_description_skips_describe_call():
    p = FakeProvider(_qa_clean)
    first = make_accessible(b"img", p)
    described = {"kind": "other", "summary": "A thing.", "detail": "", "visible_text": [],
                 "equations": [], "chart": None}
    p.calls.clear()
    res = make_accessible(b"img", p, described=described)
    assert all(not c.startswith("You are describing") for c in p.calls)
    assert res["layers"]["summary"] == "A thing." and first["kind"] == "chart"