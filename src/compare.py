"""Baseline-versus-cluster comparison table.

    python src/compare.py                 # baseline vs cluster
Reads results/baseline.csv and results/cluster.csv (written by run_benchmark.py with the same
settings) and writes results/comparison.csv and results/comparison_by_op.csv.
"""
import csv
import sys


def load(path):
    with open(path) as f:
        return list(csv.DictReader(f))


def pct(new, old):
    return round(100 * (new - old) / old, 1) if old else ""


def main():
    a, b = (sys.argv[1:3] if len(sys.argv) > 2 else ("baseline", "cluster"))
    A = {r["clients"]: r for r in load(f"results/{a}.csv")}
    B = {r["clients"]: r for r in load(f"results/{b}.csv")}
    rows = []
    for n in A:
        if n not in B:
            continue
        ra, rb = A[n], B[n]
        ta, tb = float(ra["throughput_ops_s"]), float(rb["throughput_ops_s"])
        rows.append({
            "clients": n,
            f"{a}_ops_s": ta, f"{b}_ops_s": tb, "throughput_change_pct": pct(tb, ta),
            f"{a}_avg_ms": ra["avg_latency_ms"], f"{b}_avg_ms": rb["avg_latency_ms"],
            f"{a}_p95_ms": ra["p95_latency_ms"], f"{b}_p95_ms": rb["p95_latency_ms"],
            "p95_change_pct": pct(float(rb["p95_latency_ms"]), float(ra["p95_latency_ms"])),
            f"{a}_errors": ra["errors"], f"{b}_errors": rb["errors"],
        })
    with open("results/comparison.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    for r in rows:
        print("  ".join(f"{k}={v}" for k, v in r.items()))

    OA = {(r["clients"], r["operation"]): r for r in load(f"results/{a}_by_op.csv")}
    OB = {(r["clients"], r["operation"]): r for r in load(f"results/{b}_by_op.csv")}
    ops = []
    for k, ra in OA.items():
        rb = OB.get(k)
        if not rb:
            continue
        ops.append({"clients": k[0], "operation": k[1],
                    f"{a}_avg_ms": ra["avg_latency_ms"], f"{b}_avg_ms": rb["avg_latency_ms"],
                    f"{a}_p95_ms": ra["p95_latency_ms"], f"{b}_p95_ms": rb["p95_latency_ms"],
                    "avg_ratio": round(float(rb["avg_latency_ms"]) / float(ra["avg_latency_ms"]), 2)})
    with open("results/comparison_by_op.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(ops[0]))
        w.writeheader(); w.writerows(ops)
    print("Wrote results/comparison.csv and results/comparison_by_op.csv")


if __name__ == "__main__":
    main()
