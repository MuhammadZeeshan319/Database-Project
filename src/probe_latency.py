"""Single-client latency probe: isolates the costs that explain the benchmark numbers.

One client, operations one after another (no concurrency), N timed repeats each after a warm-up:
  q2_via_<target>        Q2 by shard key, through the normal connection (mongos on the cluster)
  q2_direct_shard        Q2 sent straight to the shard primary, bypassing mongos   (cluster only)
  insert_w1              insert, w:1                 -> no wait for replication
  insert_wmajority       insert, w:"majority", j     -> waits for 2 of 3 members
  register_local         critical transaction, Main student + Main course   (one shard on the cluster)
  register_cross_shard   critical transaction, Lahore student + Main course (two shards: 2-phase commit)

Usage:  python src/probe_latency.py --label cluster     (or --label baseline on the single node)
Writes results/<label>_latency_probe.csv. Cleans up everything it wrote.
"""
import argparse
import csv
import statistics
import time

from pymongo import MongoClient, ReadPreference
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

import config as C
import sharding

SHARD_HOSTS = {"L": ["sL1", "sL2", "sL3"]}


def timed(fn, n, warm):
    for _ in range(warm):
        fn()
    out = []
    for _ in range(n):
        t = time.perf_counter(); fn(); out.append((time.perf_counter() - t) * 1000)
    return out


def shard_primary(campus):
    for h in SHARD_HOSTS[campus]:
        c = MongoClient(f"mongodb://{h}:27017/?directConnection=true")
        if c.admin.command("hello").get("isWritablePrimary"):
            return c
        c.close()
    raise RuntimeError("no primary found")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--label", default="cluster")
    ap.add_argument("-n", type=int, default=300)
    ap.add_argument("--warmup", type=int, default=30)
    a = ap.parse_args()

    client = MongoClient(C.MONGO_URI)
    db = client[C.DB_NAME]
    on_cluster = sharding.is_mongos(client)
    stuL = db.students.find_one({"campus": "L"}, sort=[("_id", 1)])["_id"]
    stuM = [d["_id"] for d in db.students.find({"campus": "M"}, {"_id": 1}).sort("_id", 1).limit(a.n + a.warmup)]
    stuLs = [d["_id"] for d in db.students.find({"campus": "L"}, {"_id": 1}).sort("_id", 1).limit(a.n + a.warmup)]
    courseM = [d["_id"] for d in db.courses.find({"campus": "M"}, {"_id": 1}).sort("_id", 1)]

    q2 = lambda d: (lambda: list(d.enrollments.find({"campus": "L", "sid": stuL},
                                                     {"_id": 0, "cid": 1, "semester": 1, "grade": 1})))
    tests = [(f"q2_via_{'mongos' if on_cluster else 'node'}", q2(db))]
    if on_cluster:
        direct = shard_primary("L")
        tests.append(("q2_direct_shard", q2(direct[C.DB_NAME])))

    r_w1 = db.get_collection("requests", write_concern=WriteConcern(w=1))
    r_wm = db.get_collection("requests", write_concern=WriteConcern(w="majority", j=True, wtimeout=5000))
    doc = lambda: {"sid": stuL, "campus": "L", "cid": courseM[0], "semester": C.CURRENT_SEMESTER,
                   "type": "add", "ts": time.time(), "src": "probe"}
    tests += [("insert_w1", lambda: r_w1.insert_one(doc())),
              ("insert_wmajority", lambda: r_wm.insert_one(doc()))]

    def register(students, campus):
        it = iter(students)

        def one():
            sid = next(it)
            cid = courseM[sid % len(courseM)]

            def txn(s):
                db.courses.find_one_and_update({"_id": cid, "$expr": {"$lt": ["$enrolled", "$capacity"]}},
                                               {"$inc": {"enrolled": 1}}, session=s)
                db.enrollments.insert_one({"sid": sid, "campus": campus, "cid": cid,
                                           "semester": C.CURRENT_SEMESTER, "grade": None,
                                           "status": "registered", "src": "probe"}, session=s)
            with client.start_session() as s:
                s.with_transaction(txn, read_concern=ReadConcern("majority"),
                                   write_concern=WriteConcern(w="majority", j=True, wtimeout=5000),
                                   read_preference=ReadPreference.PRIMARY)
        return one

    tests += [("register_local", register(stuM, "M")),
              (f"register_{'cross_shard' if on_cluster else 'lahore_student'}", register(stuLs, "L"))]

    rows = []
    try:
        for name, fn in tests:
            lat = sorted(timed(fn, a.n, a.warmup))
            row = {"label": a.label, "test": name, "n": a.n,
                   "median_ms": round(statistics.median(lat), 2),
                   "avg_ms": round(statistics.fmean(lat), 2),
                   "p95_ms": round(lat[int(0.95 * len(lat)) - 1], 2)}
            rows.append(row)
            print(f"{name:<24} median {row['median_ms']:>7} ms   avg {row['avg_ms']:>7} ms   p95 {row['p95_ms']:>7} ms")
    finally:
        db.requests.delete_many({"src": "probe"})
        db.enrollments.delete_many({"src": "probe"})
        db.courses.update_many({}, {"$set": {"enrolled": 0}})

    out = f"results/{a.label}_latency_probe.csv"
    with open(out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    print("Wrote", out)


if __name__ == "__main__":
    main()
