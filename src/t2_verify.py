"""T2 verifier: how many acknowledged registrations survived the partition.

    python src/t2_verify.py --run t2_w1_120000 --w 1 --isolated sM1 --disconnect-epoch 1797180000 --seconds 35
Reads logs/<run>_ops.csv (ACK/ERR/REJECT lines from tests/t2_writer.js), counts the run's enrollments
through mongos after the isolated node rejoined, appends to results/t2_results.csv.
"""
import argparse
import csv
import os

from pymongo import MongoClient

import config as C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--w", required=True)
    ap.add_argument("--isolated", required=True)
    ap.add_argument("--disconnect-epoch", type=float, required=True)
    ap.add_argument("--seconds", type=int, required=True)
    a = ap.parse_args()
    t_disc = a.disconnect_epoch * 1000

    acks, errs = [], []
    for line in open(f"logs/{a.run}_ops.csv"):
        p = line.strip().split(",")
        if p[0] == "ACK":
            acks.append((int(p[1]), int(p[2]), int(p[3])))
        elif p[0] == "ERR":
            errs.append((int(p[1]), int(p[2]), int(p[3]), p[4] if len(p) > 4 else ""))
    before = [x for x in acks if x[2] < t_disc]
    during = [x for x in acks if x[2] >= t_disc]

    db = MongoClient(C.MONGO_URI)[C.DB_NAME]
    stored = {d["seq"] for d in db.enrollments.find({"run": a.run}, {"seq": 1})}
    surv_before = sum(1 for x in before if x[0] in stored)
    surv_during = sum(1 for x in during if x[0] in stored)
    last_ack = max((x[2] for x in during), default=t_disc)
    err_kinds = {}
    for e in errs:
        err_kinds[e[3]] = err_kinds.get(e[3], 0) + 1

    row = {"run": a.run, "write_concern": f"w:{a.w}", "isolated_member": a.isolated, "partition_s": a.seconds,
           "acked_before_partition": len(before), "survived_before": surv_before,
           "acked_during_partition": len(during), "survived_during": surv_during,
           "acked_total": len(acks), "survived_total": surv_before + surv_during,
           "acknowledged_lost": len(acks) - (surv_before + surv_during),
           "last_ack_after_isolation_s": round((last_ack - t_disc) / 1000, 1) if during else 0,
           "errors": len(errs), "error_types": " ".join(f"{k}:{v}" for k, v in sorted(err_kinds.items()))}
    for k, v in row.items():
        print(f"  {k:<28} {v}")
    new = not os.path.exists("results/t2_results.csv")
    with open("results/t2_results.csv", "a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(row))
        if new:
            w.writeheader()
        w.writerow(row)


if __name__ == "__main__":
    main()
