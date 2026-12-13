"""Query routing evidence: explain() of the workload's queries through mongos.

For each query prints the mongos stage (SINGLE_SHARD = targeted, SHARD_MERGE = scatter-gather),
the shards contacted, and the documents/keys examined on each shard.

Usage (cluster tools container):  python src/explain_routing.py
Writes results/routing_explain.csv and the raw explain output to results/explain/<query>.json.
"""
import csv
import json
import os

from bson import json_util
from pymongo import MongoClient

import config as C

OUT_DIR = "results/explain"


def queries(db):
    # a real Lahore student and one of their completed courses, so every query returns rows
    stu = db.students.find_one({"campus": "L"}, sort=[("_id", 1)])
    enr = db.enrollments.find_one({"campus": "L", "sid": stu["_id"]}, sort=[("semester", 1)])
    sid, campus, cid, sem = stu["_id"], "L", enr["cid"], enr["semester"]
    return [
        ("Q2_enrollments_by_shard_key", "workload 65%: a student's enrollments (app sends campus + sid)",
         {"find": "enrollments", "filter": {"campus": campus, "sid": sid},
          "projection": {"_id": 0, "cid": 1, "semester": 1, "grade": 1}}),
        ("Q4_course_by_id", "workload 10%: course catalog lookup (unsharded collection)",
         {"find": "courses", "filter": {"_id": cid}}),
        ("REG_take_seat", "workload 10% (critical), step 1: conditional seat update",
         {"findAndModify": "courses", "query": {"_id": cid, "$expr": {"$lt": ["$enrolled", "$capacity"]}},
          "update": {"$inc": {"enrolled": 0}}}),
        ("Q2_without_campus", "same question without the campus field (shard-key prefix missing)",
         {"find": "enrollments", "filter": {"sid": sid},
          "projection": {"_id": 0, "cid": 1, "semester": 1, "grade": 1}}),
        ("Q3_course_roster", "Q3 from the design: everyone enrolled in one course in one semester",
         {"find": "enrollments", "filter": {"cid": cid, "semester": sem}}),
    ]


def summarise(name, desc, cmd, ex):
    qp = ex["queryPlanner"]["winningPlan"]
    stage = qp.get("stage")
    shards = qp.get("shards", [])
    es = ex.get("executionStats", {})
    per_shard = es.get("executionStages", {}).get("shards", [])
    detail = "; ".join(f"{s['shardName']}: returned {s.get('nReturned', 0)}, keys {s.get('totalKeysExamined', 0)}, "
                       f"docs {s.get('totalDocsExamined', 0)}" for s in per_shard)
    return {
        "query": name, "description": desc,
        "filter": json.dumps(cmd.get("filter", cmd.get("query")), default=str),
        "mongos_stage": stage,
        "routing": "targeted" if stage == "SINGLE_SHARD" else "scatter-gather",
        "shards_contacted": len(shards), "shard_names": " ".join(s["shardName"] for s in shards),
        "n_returned": es.get("nReturned"), "exec_ms": es.get("executionTimeMillis"),
        "per_shard": detail,
    }


def main():
    client = MongoClient(C.MONGO_URI)
    db = client[C.DB_NAME]
    os.makedirs(OUT_DIR, exist_ok=True)
    rows = []
    for name, desc, cmd in queries(db):
        ex = db.command("explain", cmd, verbosity="executionStats")
        with open(os.path.join(OUT_DIR, f"{name}.json"), "w") as f:
            f.write(json_util.dumps({"command": cmd, "explain": ex}, indent=1))
        r = summarise(name, desc, cmd, ex)
        rows.append(r)
        print(f"\n{name}  ({desc})\n  filter : {r['filter']}\n  stage  : {r['mongos_stage']} -> {r['routing']}, "
              f"{r['shards_contacted']} shard(s): {r['shard_names']}\n  result : {r['n_returned']} docs; {r['per_shard']}")
    with open("results/routing_explain.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    print("\nWrote results/routing_explain.csv and results/explain/*.json")


if __name__ == "__main__":
    main()
