"""Draws docs/design_diagram.png - the planned distributed design (Deliverable 2)."""
import matplotlib
matplotlib.use("Agg")
import matplotlib as _m
_m.rcParams["font.family"] = "Times New Roman"
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

BLUE, ORANGE, GREEN, GREY, INK = "#000000", "#000000", "#000000", "#555555", "#000000"   # all black (report style)
fig, ax = plt.subplots(figsize=(11, 6.2))
ax.set_xlim(0, 110); ax.set_ylim(0, 62); ax.axis("off")


def box(x, y, w, h, text, color, fill=None, size=9, weight="normal"):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.4,rounding_size=1.2",
                                ec=color, fc=fill or "white", lw=1.6))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size,
            color=INK, weight=weight)


def arrow(x1, y1, x2, y2, color=GREY, style="-|>"):
    ax.annotate("", (x2, y2), (x1, y1), arrowprops=dict(arrowstyle=style, color=color, lw=1.3))


box(40, 54, 30, 6, "Load generator / application\n(same workload.py as baseline)", GREY, size=9)
box(38, 42, 34, 7, "mongos router\nroutes by shard key {campus, sid}", BLUE, "#ffffff", 10, "bold")
box(82, 42, 26, 7, "Config server replica set\ncfg1  cfg2  cfg3", GREY, "#ffffff", 9)
arrow(55, 54, 55, 49.5)
arrow(72, 45.5, 81.5, 45.5, GREY, "<|-|>")

shards = [("Shard M - Main (Islamabad)", 'zone "M": campus = "M"', 3),
          ("Shard L - Lahore", 'zone "L": campus = "L"', 39),
          ("Shard F - Faisalabad", 'zone "F": campus = "F"', 75)]
for title, zone, x in shards:
    ax.add_patch(FancyBboxPatch((x, 3), 32, 31, boxstyle="round,pad=0.4,rounding_size=1.5",
                                ec=BLUE, fc="#f2f2f2", lw=1.4))
    ax.text(x + 16, 31.5, title, ha="center", fontsize=10, weight="bold", color=INK)
    ax.text(x + 16, 28.6, zone, ha="center", fontsize=8.5, color=BLUE)
    box(x + 1.5, 19, 9, 6, "Primary", ORANGE, "#ffffff", 8.5, "bold")
    box(x + 11.5, 19, 9, 6, "Secondary", GREEN, "#ffffff", 8.5)
    box(x + 21.5, 19, 9, 6, "Secondary", GREEN, "#ffffff", 8.5)
    ax.text(x + 16, 16.3, "primary -> secondaries: oplog replication", ha="center", fontsize=7.5, color=GREY)
    ax.text(x + 16, 11.5, "students, enrollments,\nrequests for this campus", ha="center",
            fontsize=8.5, color=INK)
    arrow(55, 42, x + 16, 34.6, BLUE)

ax.text(19, 5.5, "+ unsharded: courses (900),\nfaculty_public, faculty_payroll",
        ha="center", fontsize=8, color=INK, style="italic")
ax.text(55, 0.2, "3 shards x 3-member replica sets (PSS) + 3 config servers + mongos = 13 containers",
        ha="center", fontsize=8.5, color=GREY)
fig.tight_layout()
fig.savefig("docs/design_diagram.png", dpi=170)
print("Wrote docs/design_diagram.png")
