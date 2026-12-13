"""Draws docs/cluster_diagram.png - the cluster as built in Deliverable 2 (docker-compose.cluster.yml)."""
import matplotlib
matplotlib.use("Agg")
import matplotlib as _m
_m.rcParams["font.family"] = "Times New Roman"
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

BLUE, ORANGE, GREEN, GREY, INK, RED = "#000000", "#000000", "#000000", "#555555", "#000000", "#000000"   # all black (report style)
fig, ax = plt.subplots(figsize=(11, 6.2))
ax.set_xlim(0, 110); ax.set_ylim(0, 62); ax.axis("off")


def box(x, y, w, h, text, color, fill=None, size=9, weight="normal"):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.4,rounding_size=1.2",
                                ec=color, fc=fill or "white", lw=1.6))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size, color=INK, weight=weight)


def arrow(x1, y1, x2, y2, color=GREY, style="-|>"):
    ax.annotate("", (x2, y2), (x1, y1), arrowprops=dict(arrowstyle=style, color=color, lw=1.3))


box(36, 54, 38, 6, "tools container: 1-16 client processes\n(same workload.py as the baseline, MONGO_URI = mongos)", GREY, size=8.5)
box(38, 42, 34, 7, "mongos (router)\nroutes by shard key {campus, sid}", BLUE, "#ffffff", 10, "bold")
box(84, 42, 24, 7, "Config server RS: cfg1\n(1 member - known SPOF)", RED, "#ffffff", 8.5)
arrow(55, 54, 55, 49.5)
arrow(72, 45.5, 83.5, 45.5, GREY, "<|-|>")

shards = [("rsM - Main", "zone MAIN (campus M)", "sM", 3, "50% of students and enrollments\n+ unsharded courses, faculty"),
          ("rsL - Lahore", "zone LAHORE (campus L)", "sL", 39, "30% of students and enrollments"),
          ("rsF - Faisalabad", "zone FAISALABAD (campus F)", "sF", 75, "20% of students and enrollments")]
for title, zone, p, x, note in shards:
    ax.add_patch(FancyBboxPatch((x, 3), 32, 31, boxstyle="round,pad=0.4,rounding_size=1.5", ec=BLUE, fc="#f2f2f2", lw=1.4))
    ax.text(x + 16, 31.5, title, ha="center", fontsize=10, weight="bold", color=INK)
    ax.text(x + 16, 28.6, zone, ha="center", fontsize=8.5, color=BLUE)
    box(x + 1.5, 19, 9, 6, f"{p}1\nprimary", ORANGE, "#ffffff", 8.5, "bold")
    box(x + 11.5, 19, 9, 6, f"{p}2\nsecondary", GREEN, "#ffffff", 8.5)
    box(x + 21.5, 19, 9, 6, f"{p}3\nsecondary", GREEN, "#ffffff", 8.5)
    ax.text(x + 16, 15.8, "oplog replication to both secondaries", ha="center", fontsize=7.5, color=GREY)
    ax.text(x + 16, 9.0, note, ha="center", fontsize=8.5, color=INK)
    arrow(55, 42, x + 16, 34.6, BLUE)

ax.text(55, 0.2, "3 shards x 3 members + 1 config server + mongos = 11 mongo containers on one laptop (Docker VM: 4 vCPU, 3 GB)",
        ha="center", fontsize=8.5, color=GREY)
fig.tight_layout()
fig.savefig("docs/cluster_diagram.png", dpi=170)
print("Wrote docs/cluster_diagram.png")
