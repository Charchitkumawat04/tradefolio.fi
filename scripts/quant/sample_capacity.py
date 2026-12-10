"""Count pre-outcome schedule capacity using only grid/quality flags."""
from argparse import ArgumentParser
from collections import deque

from audit_fetch import AUDIT_COINS, EXTENSION_CUTOFF, HOUR, RAW, epoch, save
from audit_report import flat, load_extension_sweep, load_series, violation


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


def packed_stamps(stamps):
    selected = []
    next_allowed = 0
    for stamp in stamps:
        if stamp >= next_allowed:
            selected.append(stamp)
            next_allowed = stamp + SPACING * HOUR
    return selected


def capacity(bad, start, end, warmup, first_fold, thirds=False):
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
    selected = packed_stamps(uninterrupted)
    output = {
        "grid_hours": (end - start) // HOUR,
        "calendar_slots": max(0, 1 + (latest - earliest) // (SPACING * HOUR)),
        "after_causal_quality": len(packed_stamps(causal)), "uninterrupted_slots": len(selected),
    }
    if thirds:
        length = (end - start) // HOUR
        bounds = [start + ((index * length) // 3) * HOUR for index in range(4)]
        output["uninterrupted_slots_by_fold_third"] = [
            sum(left <= stamp < right for stamp in selected) for left, right in zip(bounds, bounds[1:])]
    return output


def extension_capacity(coin_id):
    series, _, _ = load_extension_sweep(coin_id)
    valid = {stamp for stamp, row in series.rows.items() if stamp % HOUR == 0 and stamp not in series.conflicts
             and not flat(row) and not violation(row)}
    bad = set(range(epoch(AGG_FOLDS[0][1]), epoch(AGG_FOLDS[-1][2]), HOUR)) - valid
    folds = {}
    for name, left, right in AGG_FOLDS:
        grid = range(epoch(left), epoch(right), HOUR)
        present = [stamp for stamp in grid if stamp in series.rows]
        folds[name] = {"from": left, "to_exclusive": right, "grid_hours": len(grid), "present": len(present),
                       "missing": len(grid) - len(present), "flat": sum(flat(series.rows[stamp]) for stamp in present),
                       "conflicts": sum(stamp in series.conflicts for stamp in present),
                       "violations": sum(violation(series.rows[stamp]) for stamp in present),
                       "usable": sum(stamp in valid for stamp in present)}
    save(f"{coin_id}/sample_capacity", {
        "coin_id": coin_id, "cutoff": EXTENSION_CUTOFF, "fold_quality": folds,
        "agg": {str(warmup): {name: capacity(bad, epoch(start), epoch(end), warmup, index == 0, thirds=name == "test")
                              for index, (name, start, end) in enumerate(AGG_FOLDS)} for warmup in (24, 72, 168)},
    })
    print(f"Wrote schedule capacity without signals or returns for {coin_id}")


def main():
    parser = ArgumentParser()
    parser.add_argument("--coin-id", choices=AUDIT_COINS, default="solana")
    args = parser.parse_args()
    if args.coin_id != "solana":
        extension_capacity(args.coin_id)
        return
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
