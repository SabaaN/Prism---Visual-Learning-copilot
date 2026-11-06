"""Chart facts computed in Python from extracted data points (so numbers are never eyeballed by an LLM)."""


def _fmt(v: float) -> str:
    return f"{v:.2f}".rstrip("0").rstrip(".")


def _val(v: float, unit: str) -> str:
    return f"{_fmt(v)} {unit}".strip()


def chart_facts(points: list[tuple[str, float]], ctype: str = "bar",
                y_label: str = "", unit: str = "") -> list[str]:
    n = len(points)
    if n == 0:
        return []
    what = y_label.strip() or "the value"
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    facts: list[str] = []

    if ctype == "pie":
        total = sum(ys)
        if total > 0:
            order = sorted(range(n), key=lambda i: -ys[i])
            facts.append(f"The chart has {n} slices.")
            for i in order:
                facts.append(f"{xs[i]} is {_fmt(100 * ys[i] / total)} percent of the total.")
        return facts

    facts.append(f"The chart has {n} data point{'s' if n != 1 else ''}, from {xs[0]} to {xs[-1]}.")
    hi, lo = max(range(n), key=lambda i: ys[i]), min(range(n), key=lambda i: ys[i])
    if n > 1:
        facts.append(f"The highest {what} is {_val(ys[hi], unit)} at {xs[hi]}.")
        facts.append(f"The lowest {what} is {_val(ys[lo], unit)} at {xs[lo]}.")
        facts.append(f"The average {what} is {_val(sum(ys) / n, unit)}.")
    else:
        facts.append(f"The only value is {_val(ys[0], unit)} at {xs[0]}.")
        return facts

    if ctype in ("line", "scatter"):
        steps = [ys[i + 1] - ys[i] for i in range(n - 1)]
        change = ys[-1] - ys[0]
        direction = "rose" if change > 0 else "fell" if change < 0 else "ended where it started"
        if change != 0:
            pct = f" ({_fmt(abs(100 * change / ys[0]))} percent)" if ys[0] != 0 else ""
            facts.append(f"Overall, {what} {direction} by {_val(abs(change), unit)}{pct} from {xs[0]} to {xs[-1]}.")
        else:
            facts.append(f"Overall, {what} {direction}.")
        ups, downs = sum(s > 0 for s in steps), sum(s < 0 for s in steps)
        if downs == 0 and ups > 0:
            facts.append("It rises at every step.")
        elif ups == 0 and downs > 0:
            facts.append("It falls at every step.")
        else:
            facts.append(f"It rises {ups} time{'s' if ups != 1 else ''} and falls {downs} time{'s' if downs != 1 else ''}.")
        if ups:
            k = max(range(n - 1), key=lambda i: steps[i])
            facts.append(f"The largest increase is between {xs[k]} and {xs[k + 1]} (plus {_val(steps[k], unit)}).")
        if downs:
            k = min(range(n - 1), key=lambda i: steps[i])
            facts.append(f"The largest drop is between {xs[k]} and {xs[k + 1]} (minus {_val(abs(steps[k]), unit)}).")
    return facts