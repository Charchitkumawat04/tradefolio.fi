"""Measure audit evidence without reading A1 reports or computing trade outcomes."""
from argparse import ArgumentParser
from collections import Counter
from dataclasses import dataclass
import hashlib
import json
import math
from pathlib import Path
from statistics import median

from audit_fetch import (AUDIT_COINS, EXTENSION_BUDGET, EXTENSION_CAP, EXTENSION_CUTOFF, EXTENSION_GAPS,
                         EXTENSION_START, EXTENSION_WINDOWS, HOUR, RAW, aggregate_windows,
                         early_windows, edge_controls, epoch, hourly_edge, save, utc)


@dataclass
class Series:
    step: int
    rows: dict
    duplicates: Counter
    conflicts: set
    material_conflicts: set
    max_price_delta_bps: float
    max_volume_delta: float
    flat_deltas_last_wins: dict
    boundaries: set
    page_orders: Counter
    pages: int

    def subset(self, first=None, last=None):
        rows = {stamp: row for stamp, row in self.rows.items()
                if (first is None or stamp >= first) and (last is None or stamp <= last)}
        return Series(self.step, rows, Counter({stamp: self.duplicates[stamp] for stamp in rows
                      if stamp in self.duplicates}), self.conflicts & rows.keys(),
                      self.material_conflicts & rows.keys(), self.max_price_delta_bps,
                      self.max_volume_delta, {stamp: delta for stamp, delta in
                                              self.flat_deltas_last_wins.items() if stamp in rows},
                      self.boundaries & rows.keys(), self.page_orders, self.pages)


def read(path):
    return json.loads(path.read_bytes())


def rows_from(path, aggregate=False):
    payload = read(path)
    if aggregate:
        return {row[0] // 1000: row[1:] for row in payload}
    return {row[0]: row[1:] for row in payload["data"]["attributes"]["ohlcv_list"]}


def load_series(directory, step, page_paths=None):
    is_aggregate = directory.name == "aggregate"
    rows, duplicates, conflicts, boundaries = {}, Counter(), set(), set()
    material_conflicts = set()
    flat_deltas = {}
    max_price_delta, max_volume_delta = 0.0, 0.0
    page_orders = Counter()
    paths = sorted(directory.glob("page_*.json")) if page_paths is None else page_paths
    for path in paths:
        payload = read(path)
        page = payload if is_aggregate else payload["data"]["attributes"]["ohlcv_list"]
        if not page:
            page_orders["empty"] += 1
            continue
        timestamps = []
        for raw_stamp, *values in page:
            if type(raw_stamp) is not int or (is_aggregate and raw_stamp % 1000):
                raise ValueError(f"Unexpected timestamp units in {path}")
            if len(values) != (4 if is_aggregate else 5):
                raise ValueError(f"Unexpected OHLC(V) width in {path}")
            stamp = raw_stamp // 1000 if is_aggregate else raw_stamp
            if stamp in rows:
                duplicates[stamp] += 1
                flat_deltas[stamp] = int(flat(values)) - int(flat(rows[stamp]))
                if values != rows[stamp]:
                    conflicts.add(stamp)
                    previous = rows[stamp]
                    if any(not math.isclose(left, right, rel_tol=1e-12, abs_tol=1e-12)
                           for left, right in zip(values, previous)):
                        material_conflicts.add(stamp)
                    price_delta = max((abs(basis(new, old)) for new, old in
                                       zip(values[:4], previous[:4]) if old), default=0.0)
                    max_price_delta = max(max_price_delta, price_delta)
                    if not is_aggregate:
                        max_volume_delta = max(max_volume_delta, abs(values[4] - previous[4]))
            else:
                rows[stamp] = values
            timestamps.append(stamp)
        boundaries.update((min(timestamps), max(timestamps)))
        if len(timestamps) == 1:
            page_orders["single"] += 1
        elif all(left < right for left, right in zip(timestamps, timestamps[1:])):
            page_orders["ascending"] += 1
        elif all(left > right for left, right in zip(timestamps, timestamps[1:])):
            page_orders["descending"] += 1
        else:
            page_orders["other"] += 1
    return Series(step, rows, duplicates, conflicts, material_conflicts, max_price_delta,
                  max_volume_delta, flat_deltas, boundaries, page_orders, len(paths))


def violation(row):
    opened, high, low, closed = row[:4]
    return (not all(math.isfinite(value) and value > 0 for value in row[:4])
            or not low <= min(opened, closed) <= max(opened, closed) <= high)


def flat(row):
    return len(set(row[:4])) == 1


def runs(timestamps, step):
    ranges = []
    for stamp in sorted(timestamps):
        if not ranges or stamp - ranges[-1][1] != step:
            ranges.append([stamp, stamp])
        else:
            ranges[-1][1] = stamp
    return [{"first": utc(left), "last": utc(right), "bars": (right - left) // step + 1}
            for left, right in ranges]


def canonical_digest(rows):
    digest = hashlib.sha256()
    for stamp, row in sorted(rows.items()):
        line = json.dumps([stamp, *row], separators=(",", ":"), allow_nan=False)
        digest.update(line.encode("ascii") + b"\n")
    return digest.hexdigest()


def summarize(series):
    stamps = sorted(series.rows)
    if not stamps:
        raise ValueError("Audit series is empty")
    first, last = stamps[0], stamps[-1]
    off_grid = sum(stamp % series.step != 0 for stamp in stamps)
    missing = [stamp for stamp in range(first, last + 1, series.step) if stamp not in series.rows]
    flat_stamps = [stamp for stamp, row in series.rows.items() if flat(row)]
    gap_runs = runs(missing, series.step)
    return {
        "first": utc(first), "last": utc(last), "bars": len(stamps), "missing": len(missing),
        "gap_runs": len(gap_runs), "longest_gap": max(gap_runs, key=lambda gap: gap["bars"], default=None),
        "duplicates": sum(series.duplicates.values()), "duplicate_conflict_stamps": len(series.conflicts),
        "conflicting_timestamps": [utc(stamp) for stamp in sorted(series.conflicts)],
        "material_conflicting_timestamps": [utc(stamp) for stamp in sorted(series.material_conflicts)],
        "max_overlap_price_delta_bps_full_sweep": series.max_price_delta_bps,
        "max_overlap_volume_delta_full_sweep": series.max_volume_delta,
        "zero_volume": None if len(series.rows[first]) == 4 else sum(
            row[4] == 0 for row in series.rows.values()),
        "ohlc_violations": sum(map(violation, series.rows.values())),
        "off_grid": off_grid, "flat_bars": len(flat_stamps),
        "flat_bars_last_wins": len(flat_stamps) + sum(series.flat_deltas_last_wins.values()),
        "flat_classification_changed": [utc(stamp) for stamp, delta in
                                        sorted(series.flat_deltas_last_wins.items()) if delta],
        "gaps": gap_runs, "flats": runs(flat_stamps, series.step),
        "flat_by_year": Counter(utc(stamp)[:4] for stamp in flat_stamps),
        "pages": series.pages, "page_orders": series.page_orders,
        "digest": canonical_digest(series.rows),
    }


def distribution(values):
    values = sorted(values)
    if not values:
        return {"n": 0}
    magnitudes = sorted(map(abs, values))
    return {"n": len(values), "min": values[0], "median": median(values),
            "median_abs": median(magnitudes),
            "p95_abs": magnitudes[math.ceil(0.95 * len(values)) - 1],
            "p99_abs": magnitudes[math.ceil(0.99 * len(values)) - 1],
            "max": values[-1], "mae": sum(magnitudes) / len(values)}


def basis(candidate, reference):
    return 10000 * (candidate / reference - 1)


def comparison(aggregate, hourly):
    # Pair AGG close c with POOL open c-1h or c, using one shared set of c.
    times = sorted(aggregate.keys() & hourly.keys() &
                   {stamp + HOUR for stamp in hourly})
    return {
        "first": utc(times[0]), "last": utc(times[-1]),
        "level_bps": {str(shift): distribution(
            basis(hourly[stamp - shift][3], aggregate[stamp][3]) for stamp in times)
            for shift in (HOUR, 0)},
        "log_return_difference_bps": {str(shift): distribution(
            10000 * (math.log(hourly[stamp - shift][3] / hourly[stamp - shift - HOUR][3]) -
                     math.log(aggregate[stamp][3] / aggregate[stamp - HOUR][3]))
            for stamp in times if stamp - HOUR in aggregate and stamp - 2 * HOUR in hourly)
            for shift in (HOUR, 0)},
        "range_difference_bps": distribution(
            10000 * ((hourly[stamp - HOUR][1] - hourly[stamp - HOUR][2]) / hourly[stamp - HOUR][3] -
                     (aggregate[stamp][1] - aggregate[stamp][2]) / aggregate[stamp][3])
            for stamp in times),
    }


def coverage(aggregate, hourly, fine, step):
    aligned = {stamp for stamp in hourly if stamp + HOUR in aggregate}
    counts = Counter()
    rollups = {field: [] for field in ("open", "high", "low", "close", "volume")}
    adjacent_error = {shift: [] for shift in (-step, 0, step)}
    for stamp, hour in hourly.items():
        grid = range(stamp, stamp + HOUR, step)
        rows = [fine[tick] for tick in grid if tick in fine]
        if rows:
            counts["pool_any"] += 1
            counts["aligned_any"] += stamp in aligned
        if len(rows) != len(grid):
            continue
        counts["pool_full"] += 1
        counts["aligned_full"] += stamp in aligned
        rolled = (rows[0][0], max(row[1] for row in rows), min(row[2] for row in rows),
                  rows[-1][3], sum(row[4] for row in rows))
        for field, value, expected in zip(rollups, rolled, hour):
            if expected:
                rollups[field].append(basis(value, expected))
        if stamp + step in fine and stamp + HOUR in fine and stamp - step in fine:
            for shift, values in adjacent_error.items():
                values.append(basis(fine[stamp + HOUR - step + shift][3], hour[3]))
    return {"aggregate_hours": len(aggregate), "pool_hours": len(hourly), "aligned": len(aligned),
            "counts": counts, "full_rollup_bps": {field: distribution(values)
                                                  for field, values in rollups.items()},
            "hour_close_vs_fine_shift_bps": {shift: distribution(values)
                                             for shift, values in adjacent_error.items()}}


def repeat_and_currency():
    folder = RAW / "checks"
    result = []
    for index in range(3):
        tags = [f"{index}_1", f"{index}_2"]
        row_tests = {}
        for label, aggregate in (("agg", True), ("usd", False)):
            paths = [folder / f"{label}_{tag}.json" for tag in tags]
            first, second = (rows_from(path, aggregate) for path in paths)
            row_tests[label] = {"first": utc(min(first)), "last": utc(max(first)),
                                "rows": len(first), "keys_changed": len(first.keys() ^ second.keys()),
                                "values_changed": sum(first[stamp] != second[stamp]
                                                      for stamp in first.keys() & second.keys()),
                                "raw_equal": paths[0].read_bytes() == paths[1].read_bytes()}
        dollars = rows_from(folder / f"usd_{tags[0]}.json")
        tokens = rows_from(folder / f"token_{index}.json")
        aggregate = rows_from(folder / f"agg_{tags[0]}.json", True)
        market = {stamp // 1000: value for stamp, value in read(folder / f"market_{index}.json")["prices"]
                  if stamp % (HOUR * 1000) == 0}
        common = [stamp for stamp in aggregate if all(stamp + delta in market
                  for delta in (-HOUR, 0, HOUR))]
        quote_path = RAW / "quote_checks" / f"usdc_{index}.json"
        usdc = {stamp // 1000: value for stamp, value in read(quote_path)["prices"]
                if stamp % (HOUR * 1000) == 0}
        fx_common = [stamp for stamp in dollars.keys() & tokens.keys()
                     if all(stamp + delta in usdc for delta in (0, HOUR, 2 * HOUR))]
        result.append({
            "repeat": row_tests,
            "before_boundary": [utc(stamp) for stamp in rows_from(folder / f"before_{index}.json")],
            "inside_boundary": [utc(stamp) for stamp in rows_from(folder / f"inside_{index}.json")],
            "currency_close_bps": distribution(basis(dollars[stamp][3], tokens[stamp][3])
                                                for stamp in dollars.keys() & tokens.keys()),
            "currency_ohlc_bps": {field: distribution(
                basis(dollars[stamp][column], tokens[stamp][column])
                for stamp in dollars.keys() & tokens.keys())
                for column, field in enumerate(("open", "high", "low", "close"))},
            "inferred_fx_error_vs_usdc_bps": {delta: distribution(
                basis(dollars[stamp][3] / tokens[stamp][3], usdc[stamp + delta])
                for stamp in fx_common) for delta in (0, HOUR, 2 * HOUR)},
            "market_chart_close_bps": {delta: distribution(basis(aggregate[stamp][3], market[stamp + delta])
                                                            for stamp in common)
                                       for delta in (-HOUR, 0, HOUR)},
        })
    return result


def gap_results(series):
    folder = RAW / "gaps"
    results = {}
    for is_agg, label in ((True, "agg"), (False, "minute")):
        gaps = summarize(series["agg" if is_agg else "pool_1m"])["gaps"] if is_agg else read(
            folder / "selection.json")
        entries = []
        for index, gap in enumerate(gaps):
            step = HOUR if is_agg else 60
            left, right = epoch(gap["first"]), epoch(gap["last"])
            times = set(range(left, right + step, step))
            filename = "agg_gap" if is_agg else "minute_sparse"
            sparse = rows_from(folder / f"{filename}_{index}.json", is_agg)
            result = {**gap, "found_sparse": len(times & sparse.keys()),
                      "bracket_sparse": left - step in sparse and right + step in sparse}
            if not is_agg:
                dense = rows_from(folder / f"minute_empty_{index}.json")
                result["zero_volume_flats"] = sum(stamp in dense and dense[stamp][4] == 0
                                                  and flat(dense[stamp]) for stamp in times)
                result["page_boundary"] = (left - step in series["pool_1m"].boundaries
                                           or right + step in series["pool_1m"].boundaries)
            entries.append(result)
        results[label] = entries
    return results


def boundary_results(series):
    folder = RAW / "boundaries"
    result = {"conflicts": {}, "launch": {}}
    for step, name in ((60, "pool_1m"), (300, "pool_5m")):
        value = series[name]
        stamps = sorted(value.conflicts)[:12]
        variants = {stamp: set() for stamp in stamps}
        seams = []
        previous = None
        for path in sorted((RAW / f"pool_{step}").glob("page_*.json")):
            rows = rows_from(path)
            if not rows:
                continue
            newest = max(rows)
            if previous is not None and newest != previous:
                seams.append({"page": path.stem, "prior_oldest": utc(previous),
                              "newest": utc(newest)})
            previous = min(rows)
            for stamp in rows.keys() & variants.keys():
                variants[stamp].add(tuple(rows[stamp]))
        entries = []
        for index, stamp in enumerate(stamps):
            rows = rows_from(folder / f"conflict_{step}_{index}.json")
            entries.append({"stamp": utc(stamp), "first_matches": rows.get(stamp) == value.rows[stamp],
                            "variant_matches": stamp in rows and tuple(rows[stamp]) in variants[stamp],
                            "distinct_original_rows": len(variants[stamp])})
        result["conflicts"][name] = entries
        result.setdefault("non_repeating_seams", {})[name] = seams
    for path in sorted(folder.glob("launch_*.json")):
        result["launch"][path.stem] = [utc(stamp) for stamp in rows_from(path)]
    hour_pages = sorted((RAW / "pool_3600").glob("page_*.json"))
    result["hour_meta"] = sorted({tuple(read(path)["meta"][side]["address"]
                                        for side in ("base", "quote")) for path in hour_pages})
    return result


def live_results():
    directory = RAW / "live"
    calls = {call["name"]: call for call in map(json.loads, (directory / "calls.jsonl").open())
             if call["status"] == 200}
    result = {}
    for name, step in (("agg", HOUR), ("hour", HOUR), ("minute", 60)):
        snapshots = []
        captured = []
        for suffix in (1, 2):
            probe = f"{name}_{suffix}"
            rows = rows_from(directory / f"{probe}.json", name == "agg")
            captured.append(rows)
            stamp = max(rows)
            end = stamp if name == "agg" else stamp + step
            snapshots.append({"requests": [calls[probe]["start_utc"], calls[probe]["end_utc"]],
                              "newest": utc(stamp), "interval_end": utc(end),
                              "before_end_at_response": epoch(calls[probe]["end_utc"]) < end,
                              "latest_volume": rows[stamp][4] if name != "agg" else None})
        result[name] = {"snapshots": snapshots, "changed_stamps": [
            utc(stamp) for stamp in sorted(captured[0].keys() & captured[1].keys())
            if captured[0][stamp] != captured[1][stamp]]}
    return result


def call_stats():
    result = {}
    for path in sorted(RAW.glob("*/calls.jsonl")):
        calls = list(map(json.loads, path.open()))
        durations = distribution(call["elapsed_ms"] for call in calls)
        result[path.parent.name] = {
            "first": calls[0]["start_utc"], "last": calls[-1]["end_utc"],
            "status": Counter(call["status"] for call in calls),
            "median_ms": durations["median"], "p95_ms": durations["p95_abs"],
            "log_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }
    return result


def extension_payload(directory, name, calls, endpoint, start, end):
    entry = calls.get(name)
    path = directory / f"{name}.json"
    if entry is None or not path.is_file():
        raise ValueError(f"Missing saved response and receipt: {directory.name}/{name}")
    body = path.read_bytes()
    if (entry["path"] != endpoint or entry["sha256"] != hashlib.sha256(body).hexdigest()
            or entry["params"] != {"vs_currency": "usd", "interval": "hourly", "from": start, "to": end}):
        raise ValueError(f"Request or SHA-256 mismatch: {directory.name}/{name}")
    return json.loads(body)


def extension_log(directory):
    with (directory / "calls.jsonl").open() as handle:
        records = list(map(json.loads, handle))
    return records, {record["name"]: record for record in records if record["status"] == 200}


def extension_rows(payload, start, end, width):
    if not isinstance(payload, list):
        raise ValueError("Expected a list of historical rows")
    rows = {}
    for row in payload:
        if (not isinstance(row, list) or len(row) != width or type(row[0]) is not int or row[0] % 1000
                or any(type(value) not in (float, int) or not math.isfinite(value) for value in row[1:])):
            raise ValueError("Unexpected row layout, timestamp units, or non-finite value")
        stamp = row[0] // 1000
        if not start <= stamp <= end:
            raise ValueError("Provider returned a timestamp outside the requested range")
        rows.setdefault(stamp, row[1:])
    return rows


def load_extension_sweep(coin_id):
    endpoint = f"/coins/{coin_id}/ohlc/range"
    directory = RAW / coin_id / "aggregate"
    early_directory = RAW / coin_id / "early"
    forward_records, forward_calls = extension_log(directory)
    early_records, early_calls = extension_log(early_directory)
    cutoff = epoch(EXTENSION_CUTOFF)
    intervals = list(aggregate_windows(epoch(EXTENSION_START), cutoff))
    if set(forward_calls) != {name for name, _, _ in intervals}:
        raise ValueError("Incomplete forward sweep or extra response receipts")
    pages, early_pages = [], []
    empty_before = None
    for name, start, end in intervals:
        payload = extension_payload(directory, name, forward_calls, endpoint, start, end)
        rows = extension_rows(payload, start, end, 5)
        pages.append((directory / f"{name}.json", payload, rows))
    for name, start, end in early_windows():
        payload = extension_payload(early_directory, name, early_calls, endpoint, start, end)
        rows = extension_rows(payload, start, end, 5)
        early_pages.append((early_directory / f"{name}.json", payload, rows))
        if not rows:
            empty_before = {"from": utc(start), "to": utc(end)}
            break
    expected_early = {path.stem for path, _, _ in early_pages} | {"hourly_transition", "pre_hourly_control"}
    previous_controls = set(early_calls) - expected_early
    if not expected_early <= set(early_calls) or previous_controls not in (set(), {"edge_control", "edge_prior"}):
        raise ValueError("Unexpected receipt in early sweep")
    chronological = early_pages[::-1] + pages
    series = load_series(directory, HOUR, [path for path, _, _ in chronological])
    first_hour = hourly_edge(payload for _, payload, _ in early_pages)
    controls = {}
    for name, start, end in edge_controls(first_hour):
        controls[name] = (extension_rows(extension_payload(early_directory, name, early_calls, endpoint,
                                                           start, end), start, end, 5), start, end)
    edge, _, edge_end = controls["hourly_transition"]
    prior, _, _ = controls["pre_hourly_control"]
    if previous_controls:
        stitched = sorted({stamp for _, _, rows in early_pages for stamp in rows})
        false_edge = next(left for left, right in zip(stitched, stitched[1:]) if right - left == HOUR)
        for (_, start, end), previous_name in zip(edge_controls(false_edge), ("edge_control", "edge_prior")):
            extension_rows(extension_payload(early_directory, previous_name, early_calls, endpoint, start, end),
                           start, end, 5)
    hourly_control = {stamp: row for stamp, row in edge.items() if stamp >= first_hour}
    edge_sweep = {stamp: series.rows[stamp] for stamp in range(first_hour, edge_end + 1, HOUR) if stamp in series.rows}
    before = {stamp: row for stamp, row in series.rows.items() if stamp < first_hour}
    before_stamps = sorted(before)
    prior_stamps = sorted(prior)
    adjacency = [(left.keys() & right.keys()) for (_, _, left), (_, _, right) in zip(chronological, chronological[1:])]
    duplicates = [stamp for shared in adjacency for stamp in shared if stamp >= first_hour]
    hourly = series.subset(first=first_hour)
    boundaries = {
        "forward_pages": len(pages), "early_pages": len(early_pages), "early_empty": empty_before,
        "earliest_probed_from": utc(min(record["params"]["from"] for record in early_records)),
        "first_nonflat_hourly": utc(min(stamp for stamp, row in hourly.rows.items() if not flat(row) and not violation(row))),
        "prefallback_first": utc(before_stamps[0]) if before_stamps else None,
        "prefallback_last": utc(before_stamps[-1]) if before_stamps else None,
        "prefallback_rows": len(before), "prefallback_flat_rows": sum(map(flat, before.values())),
        "prefallback_steps_seconds": Counter(right - left for left, right in zip(before_stamps, before_stamps[1:])),
        "exploratory_seam_candidate_controls": len(previous_controls),
        "edge_first_hourly": utc(min(hourly_control)) if hourly_control else None,
        "edge_hourly_rows": len(hourly_control), "edge_hourly_matches_sweep": hourly_control == edge_sweep,
        "edge_prior_rows": len(prior), "edge_prior_flat_rows": sum(map(flat, prior.values())),
        "edge_prior_steps_seconds": Counter(right - left for left, right in zip(prior_stamps, prior_stamps[1:])),
        "hourly_adjacent_seams_sharing_labels": sum(any(stamp >= first_hour for stamp in shared) for shared in adjacency),
        "hourly_adjacent_shared_labels_including_repeats": len(duplicates),
        "within_page_duplicates": sum(len(payload) - len(rows) for _, payload, rows in chronological),
        "raw_hourly_ohlc_violations": sum(violation(row[1:]) for _, payload, _ in chronological
                                          for row in payload if row[0] // 1000 >= first_hour),
    }
    return hourly, boundaries, {"aggregate": forward_records, "early": early_records}


def extension_checks(coin_id, sweep):
    directory = RAW / coin_id / "checks"
    records, calls = extension_log(directory)
    if len(calls) != 9:
        raise ValueError("Expected nine successful historical check receipts")
    output = []
    for index, date in enumerate(EXTENSION_WINDOWS):
        end = epoch(date)
        start = end - 7 * 24 * HOUR
        names = (f"agg_{index}_1", f"agg_{index}_2")
        endpoint = f"/coins/{coin_id}/ohlc/range"
        first, second = (extension_rows(extension_payload(directory, name, calls, endpoint, start, end), start, end, 5)
                         for name in names)
        market_endpoint = f"/coins/{coin_id}/market_chart/range"
        market_data = extension_payload(directory, f"market_{index}", calls, market_endpoint, start, end)
        market = extension_rows(market_data["prices"], start, end, 2)
        market = {stamp: value[0] for stamp, value in market.items() if stamp % HOUR == 0 and value[0] > 0}
        shifts = (-HOUR, 0, HOUR)
        cohort = [stamp for stamp, row in first.items() if not violation(row)
                  and all(stamp + delta in market for delta in shifts)]
        comparable = first.keys() & second.keys()
        sweep_window = {stamp: sweep.rows[stamp] for stamp in range(start, end + 1, HOUR) if stamp in sweep.rows}
        output.append({
            "anchor_utc": date, "rows_first": len(first), "rows_second": len(second),
            "same_rows": sum(first[stamp] == second[stamp] for stamp in comparable),
            "keys_changed": len(first.keys() ^ second.keys()),
            "values_changed": sum(first[stamp] != second[stamp] for stamp in comparable),
            "raw_equal": calls[names[0]]["sha256"] == calls[names[1]]["sha256"],
            "rows_equal_to_sweep": first == sweep_window and second == sweep_window,
            "common_clock_rows": len(cohort),
            "close_price_deviation_bp": {delta: distribution(basis(first[stamp][3], market[stamp + delta])
                                                             for stamp in cohort) for delta in shifts},
        })
    return output, records


def summarize_call_records(records):
    durations = distribution(record["elapsed_ms"] for record in records)
    return {"attempts_logged": len(records), "status": Counter(record["status"] for record in records),
            "first": min(record["start_utc"] for record in records), "last": max(record["end_utc"] for record in records),
            "median_ms": durations["median"], "p95_ms": durations["p95_abs"]}


def extension_gap_checks(coin_id, sweep):
    directory = RAW / coin_id / "gaps"
    records, calls = extension_log(directory)
    if set(calls) != {f"gap_{index}" for index in range(len(EXTENSION_GAPS))}:
        raise ValueError("Unexpected centered gap receipts")
    endpoint = f"/coins/{coin_id}/ohlc/range"
    controls = []
    for index, (first, last) in enumerate(EXTENSION_GAPS):
        left, right = epoch(first), epoch(last)
        start, end = left - 4 * HOUR, right + 4 * HOUR
        control = extension_rows(extension_payload(directory, f"gap_{index}", calls, endpoint, start, end),
                                 start, end, 5)
        expected = {stamp: sweep.rows[stamp] for stamp in range(start, end + 1, HOUR) if stamp in sweep.rows}
        interval = range(left, right + 1, HOUR)
        controls.append({"first": first, "last": last, "missing": runs([stamp for stamp in interval if stamp not in control], HOUR),
                         "flat_rows": sum(stamp in control and flat(control[stamp]) for stamp in interval),
                         "found_both_flanks": left - HOUR in control and right + HOUR in control,
                         "matches_sweep": control == expected})
    return controls, records


def report_extension(coin_id):
    series, boundaries, groups = load_extension_sweep(coin_id)
    checks, groups["checks"] = extension_checks(coin_id, series)
    gap_checks, groups["gaps"] = extension_gap_checks(coin_id, series)
    total = [record for records in groups.values() for record in records]
    with EXTENSION_BUDGET.open() as handle:
        reservations = list(map(json.loads, handle))
    coin_reservations = [record for record in reservations if record["path"].split("/")[2] == coin_id]
    audit = summarize(series)
    audit["flat_by_month"] = Counter(utc(stamp)[:7] for stamp, row in series.rows.items() if flat(row))
    save(f"{coin_id}/audit_report", {"coin_id": coin_id, "cutoff": EXTENSION_CUTOFF, "sweep": audit,
                                    "boundaries": boundaries, "checks": checks, "gap_checks": gap_checks,
                                    "calls": {name: summarize_call_records(records) for name, records in groups.items()},
                                    "total": summarize_call_records(total), "verified_response_hashes": sum(
                                        record["status"] == 200 for record in total),
                                    "reserved_attempts": len(coin_reservations),
                                    "shared_reserved_attempts": len(reservations), "shared_attempt_cap": EXTENSION_CAP})
    print(f"Wrote independent aggregate evidence for {coin_id}")


def main():
    parser = ArgumentParser()
    parser.add_argument("--sweeps-only", action="store_true")
    parser.add_argument("--cutoff", default="2026-12-10T07:27:25Z")
    parser.add_argument("--coin-id", choices=AUDIT_COINS, default="solana")
    args = parser.parse_args()
    if args.coin_id != "solana":
        if args.cutoff != EXTENSION_CUTOFF or args.sweeps_only:
            parser.error("BTC and ETH reporting requires the full snapshot at the fixed cutoff")
        report_extension(args.coin_id)
        return
    cutoff = epoch(args.cutoff)
    aggregate = load_series(RAW / "aggregate", HOUR)
    pool_1h = load_series(RAW / "pool_3600", HOUR)
    pool_1m = load_series(RAW / "pool_60", 60)
    pool_5m = load_series(RAW / "pool_300", 300)
    series = {"agg": aggregate, "pool_1h": pool_1h, "pool_1m": pool_1m, "pool_5m": pool_5m}
    completed = {
        name: value.subset(last=cutoff if name == "agg" else cutoff - value.step).rows
        for name, value in series.items()
    }
    a1_cutoffs = {"agg": "2026-12-10T06:00:00Z", "pool_1h": "2026-12-10T07:00:00Z",
                  "pool_1m": "2026-12-10T07:09:00Z", "pool_5m": "2026-12-10T07:05:00Z"}
    result = {
        "sweeps": {name: summarize(value) for name, value in series.items()},
        "asof_a1": {name: summarize(value.subset(last=epoch(a1_cutoffs[name])))
                    for name, value in series.items()},
        "closed": {name: {"bars": len(rows), "last": utc(max(rows)), "digest": canonical_digest(rows)}
                   for name, rows in completed.items()},
        "coverage": {name: coverage(completed["agg"], completed["pool_1h"], completed[name], step)
                     for name, step in (("pool_1m", 60), ("pool_5m", 300))},
        "coverage_excluding_conflicts": {
            name: coverage(completed["agg"], completed["pool_1h"],
                           {stamp: row for stamp, row in completed[name].items()
                            if stamp not in series[name].conflicts}, step)
            for name, step in (("pool_1m", 60), ("pool_5m", 300))},
        "coverage_excluding_material_conflicts": {
            name: coverage(completed["agg"], completed["pool_1h"],
                           {stamp: row for stamp, row in completed[name].items()
                            if stamp not in series[name].material_conflicts}, step)
            for name, step in (("pool_1m", 60), ("pool_5m", 300))},
        "aligned_vs_unaligned": comparison(completed["agg"], completed["pool_1h"]),
        "live": live_results(),
        "calls": call_stats(),
    }
    if not args.sweeps_only:
        result.update({"repeat_and_currency": repeat_and_currency(), "gap_checks": gap_results(series),
                       "boundary_checks": boundary_results(series)})
    save("audit_sweeps" if args.sweeps_only else "audit_report", result)
    print("Wrote independent coverage and comparison evidence")


if __name__ == "__main__":
    main()
