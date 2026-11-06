import json

from agents.perception import _parse, _repair, perceive

# the exact kind of reply that crashed perception: a text-heavy page, cut off mid-string
TRUNCATED = ('{\n  "domain": "other",\n  "template": "unknown",\n  "objects": [],\n  "labels": [\n'
             '    "Control of gene expression:",\n    "DNA modifications",\n    "methylation + acetylation",\n'
             '    "epigenetics: modification to DNA or histones, does not effect bases",\n    "cytoplasmic determinants",\n ')


class Fake:
    def __init__(self, replies):
        self.replies, self.tokens = list(replies), []

    def complete(self, prompt, img, mime="image/jpeg", max_tokens=None):
        self.tokens.append(max_tokens)
        return self.replies.pop(0)


def test_valid_json_is_untouched():
    d, repaired = _parse('{"a": [1, 2], "b": "x"}')
    assert d == {"a": [1, 2], "b": "x"} and repaired is False


def test_truncated_reply_is_recovered():
    d, repaired = _parse(TRUNCATED)
    assert repaired is True
    assert d["template"] == "unknown" and d["labels"][0] == "Control of gene expression:"
    assert len(d["labels"]) == 5          # the complete items survive, the cut-off tail is dropped


def test_repair_handles_nested_cut_and_strings_with_commas():
    d = json.loads(_repair('{"objects": [{"id": "a", "type": "b", "params": {"mass_kg": 5, "angle'))
    assert d == {"objects": [{"id": "a", "type": "b", "params": {"mass_kg": 5}}]}
    d = json.loads(_repair('{"labels": ["a, b", "c, d", "unfini'))
    assert d == {"labels": ["a, b", "c, d"]}


def test_perceive_survives_a_cut_off_page_and_caps_confidence():
    scene, trace = perceive(b"img", Fake([TRUNCATED]))
    assert scene.template == "unknown" and scene.confidence <= 0.5 and len(scene.labels) == 5
    assert trace[0]["status"] == "issues" and "cut off" in trace[0]["detail"]


def test_labels_are_capped_and_missing_fields_default():
    many = json.dumps({"labels": [f"line {i}" for i in range(40)]})
    scene, _ = perceive(b"img", Fake([many]))
    assert len(scene.labels) == 12 and scene.confidence == 0.3 and scene.template == "unknown"


def test_garbage_then_valid_retries():
    scene, trace = perceive(b"img", Fake(["no json here", json.dumps({"summary": "ok", "confidence": 0.9})]))
    assert scene.summary == "ok" and [t["status"] for t in trace] == ["invalid", "ok"]


def test_token_budget_is_passed(monkeypatch):
    monkeypatch.setenv("PERCEIVE_MAX_TOKENS", "700")
    f = Fake([json.dumps({"summary": "x"})])
    perceive(b"img", f)
    assert f.tokens == [700]