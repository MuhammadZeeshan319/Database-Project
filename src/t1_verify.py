"""T1 verifier: acknowledged versus stored, longest pause, errors per campus.

    python src/t1_verify.py --run t1_rsL_1 --shard rsL --killed sL1 --kill-time 2026-12-13T12:00:00.123Z
Reads logs/<run>_ops.csv, queries the cluster through mongos, writes logs/<run>_summary.txt and
appends one row per campus to results/t1_results.csv.
"""
import argparse
import csv
import os
from datetime import datetime

from pymongo import MongoClient

import config as C

SHARD_CAMPUS = {"rsM": "M", "rsL": "L", "rsF": "F"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--shard", required=True)
    ap.add_argument("--killed", required=True)
    ap.add_argument("--kill-time", required=True, help="ISO time the container was killed (docker inspect)")
    a = ap.parse_args()
    kill_t = datetime.fromisoformat(a.kill_time.replace("Z", "+00:00")[:26] + "+00:00").timestamp() \
        if "." in a.kill_time else datetime.fromisoformat(a.kill_time.replace("Z", "+00:00")).timestamp()

    ops = list(csv.DictReader(open(f"logs/{a.run}_ops.csv")))
    db = MongoClient(C.MONGO_URI)[C.DB_NAME]
    stored = {d["_id"] for d in db.requests.find({"run": a.run}, {"_id": 1})}
    stored |= {d["_id"] for d in db.enrollments.find({"run": a.run}, {"_id": 1})}

    lines, rows = [], []
    lines.append(f"T1 run {a.run}: killed {a.killed} (primary of {a.shard}) at {a.kill_time}")
    total_acked = total_lost = 0
    for campus in C.CAMPUSES:
        mine = [o for o in ops if o["campus"] == campus]
        acked = [o for o in mine if o["status"] == "ok"]
        errors = [o for o in mine if o["status"] == "error"]
        ack_ids = {o["id"] for o in acked}
        attempted_ids = {o["id"] for o in mine if o["status"] != "rejected"}
        stored_mine = {i for i in stored if i.split("-")[-2] == campus}
        lost = sorted(ack_ids - stored_mine)
        unacked_but_stored = sorted((stored_mine & attempted_ids) - ack_ids)
        ends = sorted(float(o["t_end"]) for o in acked)
        gaps = [(ends[i + 1] - ends[i], ends[i]) for i in range(len(ends) - 1)]
        pause, pause_from = max(gaps) if gaps else (0.0, 0.0)
        longest_op = max((float(o["t_end"]) - float(o["t_start"]) for o in mine), default=0.0)
        after = [e for e in ends if e > kill_t]
        first_ack_after_kill = (after[0] - kill_t) if after else float("nan")
        regs = [o for o in acked if o["op"] == "register"]
        total_acked += len(acked); total_lost += len(lost)
        row = {"run": a.run, "killed": a.killed, "shard": a.shard, "campus": campus,
               "target_shard": campus == SHARD_CAMPUS[a.shard], "ops": len(mine), "acked": len(acked),
               "acked_registrations": len(regs), "stored_of_acked": len(ack_ids & stored_mine), "lost": len(lost),
               "errors": len(errors), "stored_but_not_acked": len(unacked_but_stored),
               "longest_pause_s": round(pause, 2), "pause_starts_after_kill_s": round(pause_from - kill_t, 2),
               "first_ack_after_kill_s": round(first_ack_after_kill, 2), "longest_single_op_s": round(longest_op, 2)}
        rows.append(row)
        lines.append(f"  campus {campus}{' (killed shard)' if row['target_shard'] else ''}: {len(mine)} ops, "
                     f"{len(acked)} acknowledged ({len(regs)} registrations), stored {row['stored_of_acked']}, "
                     f"LOST {len(lost)}, errors {len(errors)}, stored-but-not-acked {len(unacked_but_stored)}, "
                     f"longest pause {pause:.2f} s (starting {pause_from - kill_t:+.1f} s from kill), "
                     f"longest single op {longest_op:.2f} s")
        if lost:
            lines.append("    lost ids: " + ", ".join(lost[:20]))
    lines.append(f"TOTAL acknowledged {total_acked}, lost {total_lost}")
    text = "\n".join(lines)
    print(text)
    open(f"logs/{a.run}_summary.txt", "w").write(text + "\n")
    new = not os.path.exists("results/t1_results.csv")
    with open("results/t1_results.csv", "a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        if new:
            w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
