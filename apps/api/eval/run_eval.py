"""Run Prism on a labelled image set and write the results the Accuracy tab shows.

  cd apps/api
  python eval/make_examples.py              # once, makes the six sample diagrams
  python eval/run_eval.py --delay 6         # --delay keeps under the 12/min rate limit

Add your own photos: put them in eval/images/, add a row for each in eval/labels.json.
"""
import argparse, json, mimetypes, sys, time
from datetime import datetime, timezone
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).parent))
from score import score_case, summarise  # noqa: E402

HERE = Path(__file__).parent
WEB_EXAMPLES = HERE.parent.parent / "web" / "public" / "examples"
OUT = HERE.parent.parent / "web" / "public" / "eval-results.json"


def find(name: str) -> Path | None:
    for d in (HERE / "images", WEB_EXAMPLES):
        if (d / name).exists():
            return d / name
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://localhost:8000")
    ap.add_argument("--delay", type=float, default=6.0, help="seconds between images")
    ap.add_argument("--out", default=str(OUT))
    a = ap.parse_args()

    labels = json.loads((HERE / "labels.json").read_text(encoding="utf-8"))
    tol = labels.get("tolerance", 0.05)
    rows, provider = [], "unknown"
    with httpx.Client(timeout=120) as http:
        for i, case in enumerate(labels["cases"]):
            path = find(case["file"])
            if not path:
                print(f"skip {case['file']}: image not found"); continue
            pred = None
            for attempt in range(3):
                try:
                    r = http.post(f"{a.api}/perceive", files={"file": (path.name, path.read_bytes(), mimetypes.guess_type(path.name)[0] or "image/png")})
                    if r.status_code == 429:
                        time.sleep(30); continue
                    if r.status_code == 200:
                        j = r.json(); provider = j.get("provider", provider)
                        sim = j.get("simulation")
                        pred = {"template": (j["scene"].get("template") if not sim else sim["template"]) or "unknown",
                                "values": (sim or {}).get("values", {}), "missing": (sim or {}).get("missing", [])}
                    else:
                        print(f"  {path.name}: HTTP {r.status_code}")
                    break
                except httpx.HTTPError as e:
                    print(f"  {path.name}: {e}"); time.sleep(5)
            row = score_case(case, pred, tol)
            rows.append(row)
            print(f"{path.name:16} expected={row['expected']:18} got={row['got']}  wrong={row['wrong']}")
            if i < len(labels["cases"]) - 1:
                time.sleep(a.delay)

    out = {"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "provider": provider,
           "tolerance": tol, "n": len(rows), "metrics": summarise(rows), "rows": rows}
    Path(a.out).write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"\nWrote {a.out}")
    for m in out["metrics"]:
        print(f"  {m['name']}: {m['correct']}/{m['total']}")


if __name__ == "__main__":
    main()
