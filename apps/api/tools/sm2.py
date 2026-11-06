"""SM-2 spaced repetition (SuperMemo 2). Pure functions, easy to test."""

GRADES = {"again": 1, "hard": 3, "good": 4, "easy": 5}


def schedule(ef: float, interval: int, reps: int, quality: int):
    """Return (ef, interval_days, reps) after one review with quality 0-5."""
    if quality < 3:                      # failed recall: start over, ease factor unchanged
        return ef, 1, 0
    if reps == 0:
        interval = 1
    elif reps == 1:
        interval = 6
    else:
        interval = max(1, int(interval * ef + 0.5))
    ef = max(1.3, ef + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    return round(ef, 2), interval, reps + 1