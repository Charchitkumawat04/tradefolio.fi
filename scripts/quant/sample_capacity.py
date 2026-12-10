"""Count pre-outcome schedule capacity using only grid/quality flags."""
from collections import deque

from audit_fetch import HOUR, RAW, epoch, save
from audit_report import flat, load_series, violation


AGG_FOLDS = (
    ("train_1", "2020-04-10T05:00:00Z", "2021-07-01T00:00:00Z"),
    ("train_2", "2021-07-01T00:00:00Z", "2022-07-01T00:00:00Z"),
    ("train_3", "2022-07-01T00:00:00Z", "2024-01-01T00:00:00Z"),
    ("validation", "2024-01-01T00:00:00Z", "2025-07-01T00:00:00Z"),
    ("test", "2025-07-01T00:00:00Z", "2026-12-10T08:00:00Z"),
)
POOL_FOLDS = (
    ("train", "2026-05-01T01:00:00Z", "2026-08-01T00:00:00Z"),
    ("validation", "2026-08-01T00:00:00Z", "2026-10-01T00:00:00Z"),
    ("test", "2026-10-01T00:00:00Z", "2026-12-10T08:00:00Z"),
)
HORIZON = 25
SPACING = HORIZON + 1


def packed(stamps):
    count = 0
    next_allowed = 0
    for stamp in stamps:
        if stamp >= next_allowed:
            count += 1
            next_allowed = stamp + SPACING * HOUR
    return count


def capacity(bad, start, end, warmup, first_fold):
    earliest = start + max(warmup, 0 if first_fold else HORIZON) * HOUR
    latest = end - SPACING * HOUR
    queue = deque(stamp for stamp in range(start, end, HOUR) if stamp in bad)
    causal, uninterrupted = [], []
    for stamp in range(earliest, latest + 1, HOUR):
        while queue and queue[0] < stamp - warmup * HOUR:
            queue.popleft()
        if queue and queue[0] <= stamp:
            continue
        causal.append(stamp)
        if not queue or queue[0] > stamp + HORIZON * HOUR:
            uninterrupted.append(stamp)
    return {
        "grid_hours": (end - start) // HOUR,
        "calendar_slots": max(0, 1 + (latest - earliest) // (SPACING * HOUR)),
        "after_causal_quality": packed(causal), "uninterrupted_slots": packed(uninterrupted),
    }


def main():
    output = {}
    for label, directory, shift, folds in (
        ("agg", "aggregate", 0, AGG_FOLDS), ("pool", "pool_3600", HOUR, POOL_FOLDS),
    ):
        series = load_series(RAW / directory, HOUR)
        valid = {stamp + shift for stamp, row in series.rows.items()
                 if stamp not in series.conflicts and not flat(row) and not violation(row)
                 and (not shift or row[4] > 0)
                 and (not shift or stamp < epoch("2026-12-10T07:00:00Z"))}
        bad = set(range(epoch(folds[0][1]), epoch(folds[-1][2]), HOUR)) - valid
        output[label] = {
            str(warmup): {name: capacity(bad, epoch(start), epoch(end), warmup, index == 0)
                          for index, (name, start, end) in enumerate(folds)}
            for warmup in (24, 72, 168)
        }
    save("sample_capacity", output)
    print("Wrote sample capacity without computing signals or returns")


if __name__ == "__main__":
    main()
