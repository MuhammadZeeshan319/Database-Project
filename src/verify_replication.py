"""Prove replication inside the shards: count every collection on every member directly.

Connects to each member on its own (directConnection, bypassing mongos), so each count
is what that one mongod stores on disk.

Usage (cluster tools container):
    python src/verify_replication.py                 # all three shards
    python src/verify_replication.py --shards rsL    # one shard
Writes results/replication_check.csv.
"""
import argparse
import csv
import time

from pymongo import MongoClient
from pymongo.errors import AutoReconnect

import config as C

SHARDS = {"rsM": ["sM1", "sM2", "sM3"], "rsL": ["sL1", "sL2", "sL3"], "rsF": ["sF1", "sF2", "sF3"]}
COLLS = ["students", "enrollments", "requests", "courses", "faculty_public", "faculty_payroll"]


def member(host):
    return MongoClient(f"mongodb://{host}:27017/?directConnection=true&readPreference=secondaryPreferred",
                       serverSelectionTimeoutMS=30000)


def count(client, coll, tries=10):
    for i in range(tries):              # ride out brief Docker DNS hiccups on an overloaded laptop
        try:
            return client[C.DB_NAME][coll].count_documents({})
        except AutoReconnect:
            if i == tries - 1:
                raise
            time.sleep(3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shards", default="rsM,rsL,rsF")
    ap.add_argument("--out", default="results/replication_check.csv")
    a = ap.parse_args()

    rows, all_ok = [], True
    for rs in a.shards.split(","):
        hosts = SHARDS[rs]
        clients = {h: member(h) for h in hosts}
        status = clients[hosts[0]].admin.command("replSetGetStatus")
        state = {m["name"].split(":")[0]: m["stateStr"] for m in status["members"]}
        # wait (max 30 s) until every secondary has applied the primary's latest write
        for _ in range(30):
            st = clients[hosts[0]].admin.command("replSetGetStatus")
            optimes = {m["optimeDate"] for m in st["members"]}
            if len(optimes) == 1:
                break
            time.sleep(1)
        print(f"\n{rs}: " + ", ".join(f"{h}={state[h]}" for h in hosts))
        print(f"  {'collection':<16}" + "".join(f"{h:>12}" for h in hosts) + "   match")
        for coll in COLLS:
            counts = [count(clients[h], coll) for h in hosts]
            ok = len(set(counts)) == 1
            all_ok &= ok
            print(f"  {coll:<16}" + "".join(f"{n:>12,}" for n in counts) + f"   {'yes' if ok else 'NO'}")
            rows.append({"shard": rs, "collection": coll,
                         "member1": f"{hosts[0]} {state[hosts[0]]}", "count1": counts[0],
                         "member2": f"{hosts[1]} {state[hosts[1]]}", "count2": counts[1],
                         "member3": f"{hosts[2]} {state[hosts[2]]}", "count3": counts[2],
                         "match": ok})
        for c in clients.values():
            c.close()

    with open(a.out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    print(f"\nAll members match: {all_ok}.  Wrote {a.out}")


if __name__ == "__main__":
    main()
