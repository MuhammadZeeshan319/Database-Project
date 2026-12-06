"""Run the workload with 1, 4, 8 and 16 concurrent clients and write CSV results.

Usage (baseline):
    python src/run_benchmark.py --label baseline
Defaults: 60 s measured per run, 10 s warm-up, 3 repeats (repeats interleaved).

Outputs in results/:
    <label>_runs.csv    one row per individual run (every repeat)
    <label>.csv         summary per client count (mean of repeats)  <- the results table
    <label>_by_op.csv   latency per operation type (all repeats pooled)
"""
import argparse
import csv
import math
import multiprocessing as mp
import os
import statistics
import time
from array import array

from pymongo import MongoClient

import config as C
from workload import OPS, OK, REJECTED, ERROR, client_process


def pct(sorted_vals, p):
    if not sorted_vals:
        return float("nan")
    return sorted_vals[max(0, math.ceil(p / 100 * len(sorted_vals)) - 1)]


def reset(uri):
    """Undo everything the previous run wrote, so each run starts from the same state."""
    db = MongoClient(uri)[C.DB_NAME]
    db.requests.delete_many({})
    db.enrollments.delete_many({"src": "bench"})
    db.courses.update_many({}, {"$set": {"enrolled": 0}})


def run_once(uri, n_clients, warmup, duration, seed):
    ctx = mp.get_context("spawn")
    barrier, q = ctx.Barrier(n_clients), ctx.Queue()
    procs = [ctx.Process(target=client_process,
                         args=(w, uri, seed, warmup, duration, barrier, q)) for w in range(n_clients)]
    for p in procs:
        p.start()
    parts = [q.get() for _ in procs]
    for p in procs:
        p.join()
    op_ids, st, lat = array("b"), array("b"), array("d")
    for _, o, s, l in parts:
        op_ids.frombytes(o); st.frombytes(s); lat.frombytes(l)
    return op_ids, st, lat


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--label", default="baseline")
    ap.add_argument("--clients", default="1,4,8,16")
    ap.add_argument("--duration", type=int, default=60)
    ap.add_argument("--warmup", type=int, default=10)
    ap.add_argument("--repeats", type=int, default=3)
    ap.add_argument("--out", default="results")
    a = ap.parse_args()
    uri = C.MONGO_URI
    clients = [int(x) for x in a.clients.split(",")]
    os.makedirs(a.out, exist_ok=True)

    runs, pooled = [], {n: {k: [] for k in range(len(OPS))} for n in clients}
    pooled_status = {n: {k: [0, 0, 0] for k in range(len(OPS))} for n in clients}
    for rep in range(1, a.repeats + 1):
        for n in clients:
            reset(uri)
            t = time.strftime("%H:%M:%S")
            op_ids, st, lat = run_once(uri, n, a.warmup, a.duration, C.SEED + rep)
            lats = sorted(lat)
            row = {
                "label": a.label, "repeat": rep, "clients": n, "duration_s": a.duration,
                "ops": len(lats),
                "throughput_ops_s": round(len(lats) / a.duration, 1),
                "avg_latency_ms": round(statistics.fmean(lats), 3),
                "p95_latency_ms": round(pct(lats, 95), 3),
                "p99_latency_ms": round(pct(lats, 99), 3),
                "rejected": st.count(REJECTED), "errors": st.count(ERROR),
            }
            runs.append(row)
            for k, s, l in zip(op_ids, st, lat):
                pooled[n][k].append(l)
                pooled_status[n][k][s] += 1
            print(f"[{t}] rep {rep} clients {n:>2}: {row['throughput_ops_s']:>8} ops/s  "
                  f"avg {row['avg_latency_ms']:.2f} ms  p95 {row['p95_latency_ms']:.2f} ms  "
                  f"rejected {row['rejected']}  errors {row['errors']}", flush=True)

    with open(os.path.join(a.out, f"{a.label}_runs.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(runs[0]))
        w.writeheader(); w.writerows(runs)

    summary = []
    for n in clients:
        rs = [r for r in runs if r["clients"] == n]
        tp = [r["throughput_ops_s"] for r in rs]
        summary.append({
            "label": a.label, "clients": n, "repeats": len(rs), "duration_s": a.duration,
            "throughput_ops_s": round(statistics.fmean(tp), 1),
            "throughput_stdev": round(statistics.stdev(tp), 1) if len(tp) > 1 else 0.0,
            "avg_latency_ms": round(statistics.fmean(r["avg_latency_ms"] for r in rs), 2),
            "p95_latency_ms": round(statistics.fmean(r["p95_latency_ms"] for r in rs), 2),
            "p99_latency_ms": round(statistics.fmean(r["p99_latency_ms"] for r in rs), 2),
            "errors": sum(r["errors"] for r in rs),
        })
    with open(os.path.join(a.out, f"{a.label}.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(summary[0]))
        w.writeheader(); w.writerows(summary)

    with open(os.path.join(a.out, f"{a.label}_by_op.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["label", "clients", "operation", "ops", "share_pct", "avg_latency_ms",
                    "p95_latency_ms", "rejected", "errors"])
        for n in clients:
            total = sum(len(v) for v in pooled[n].values())
            for k, name in enumerate(OPS):
                l = sorted(pooled[n][k])
                w.writerow([a.label, n, name, len(l), round(100 * len(l) / total, 1),
                            round(statistics.fmean(l), 3) if l else "", round(pct(l, 95), 3) if l else "",
                            pooled_status[n][k][REJECTED], pooled_status[n][k][ERROR]])

    print(f"\nWrote {a.out}/{a.label}.csv, {a.label}_runs.csv, {a.label}_by_op.csv")


if __name__ == "__main__":
    main()
