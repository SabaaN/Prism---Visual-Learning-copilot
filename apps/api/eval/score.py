"""Pure scoring for the Prism eval. No network, so it is unit-tested."""
from __future__ import annotations


def close(got, want, tol: float) -> bool:
    if got is None:
        return False
    if want == 0:
        return abs(got) <= tol          # absolute tolerance around zero
    return abs(got - want) / abs(want) <= tol


def score_case(case: dict, pred: dict | None, tol: float) -> dict:
    """pred = {'template': str, 'values': {..}, 'missing': [..]} or None if the call failed."""
    row = {"file": case["file"], "expected": case["template"], "ok_read": pred is not None}
    if pred is None:
        row.update(got=None, template_ok=False, values_ok=False, missing_ok=False, wrong=[])
        return row
    got_t = pred.get("template") or "unknown"
    row["got"] = got_t
    row["template_ok"] = got_t == case["template"]

    want = case.get("values", {})
    got_v = pred.get("values", {}) or {}
    got_missing = set(pred.get("missing", []) or [])
    wrong = []
    if row["template_ok"] and want:
        for k, w in want.items():
            if k in got_missing or not close(got_v.get(k), w, tol):
                wrong.append(k)
    row["wrong"] = wrong
    # values only count when there is something to read
    row["values_ok"] = row["template_ok"] and not wrong if want else None
    # honesty: every value flagged missing in the label must be flagged by Prism
    exp_missing = set(case.get("missing", []))
    row["missing_ok"] = exp_missing <= got_missing if exp_missing else None
    return row


def summarise(rows: list[dict]) -> list[dict]:
    def tally(key, label, detail):
        applicable = [r for r in rows if r.get(key) is not None]
        return {"name": label, "detail": detail, "correct": sum(1 for r in applicable if r[key]), "total": len(applicable)}

    return [
        tally("template_ok", "Right diagram type", "Did Prism pick the correct template, or correctly decline?"),
        tally("values_ok", "Right numbers", "Every value within tolerance of what is printed on the image"),
        tally("missing_ok", "Asks instead of inventing", "Values absent from the image were flagged as missing"),
    ]
