"""Draw the benchmark chart from results/<label>.csv.

    python src/plot_results.py                       # baseline only
    python src/plot_results.py baseline cluster      # comparison (Deliverable 2)
"""
import csv
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
plt.rcParams["font.family"] = "Times New Roman"

COLORS = ["#000000", "#8c8c8c", "#cfcfcf"]   # black and greys (report style: all black)


def load(label):
    with open(f"results/{label}.csv") as f:
        return list(csv.DictReader(f))


def main():
    labels = sys.argv[1:] or ["baseline"]
    data = {l: load(l) for l in labels}
    clients = [int(r["clients"]) for r in data[labels[0]]]
    x = range(len(clients))
    width = 0.8 / len(labels)

    fig, (a1, a2) = plt.subplots(1, 2, figsize=(11, 4.2))
    for i, l in enumerate(labels):
        rows = data[l]
        tp = [float(r["throughput_ops_s"]) for r in rows]
        sd = [float(r["throughput_stdev"]) for r in rows]
        pos = [p - 0.4 + width * (i + 0.5) for p in x]
        bars = a1.bar(pos, tp, width, yerr=sd, capsize=3, color=COLORS[i], edgecolor="black", label=l,
                      error_kw={"ecolor": "#555555"})
        a1.bar_label(bars, fmt="%.0f", fontsize=8, padding=2)
        avg = [float(r["avg_latency_ms"]) for r in rows]
        p95 = [float(r["p95_latency_ms"]) for r in rows]
        a2.plot(clients, avg, marker="o", color=COLORS[i], label=f"{l} avg")
        a2.plot(clients, p95, marker="s", linestyle="--", color=COLORS[i], label=f"{l} p95")

    a1.set_xticks(list(x), [str(c) for c in clients])
    a1.set_xlabel("Concurrent clients"); a1.set_ylabel("Operations / second")
    a1.set_title("Throughput (mean of repeats, ±1 sd)")
    a2.set_xticks(clients); a2.set_xlabel("Concurrent clients"); a2.set_ylabel("Latency (ms)")
    a2.set_title("Average and 95th-percentile latency")
    for ax in (a1, a2):
        ax.grid(axis="y", alpha=0.3); ax.spines[["top", "right"]].set_visible(False)
        ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    out = f"results/{'_vs_'.join(labels)}_chart.png"
    fig.savefig(out, dpi=160)
    print("Wrote", out)


if __name__ == "__main__":
    main()
