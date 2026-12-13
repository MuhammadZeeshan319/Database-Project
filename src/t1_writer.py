"""T1 writer: continuous writes through mongos, one thread per campus.

Each thread loops for --duration seconds:
  - insert one registration request into `requests`  (w:"majority", j:true)
  - every 5th operation: the critical registration transaction (seat + enrollment, w:"majority")
Every operation is logged with its start/end time and outcome, so the verifier can compare
"acknowledged" with "actually stored" and measure the longest pause per campus.

Usage (tools container):
    python src/t1_writer.py --run t1_rsL_1 --duration 90
Writes logs/<run>_ops.csv.
"""
import argparse
import csv
import os
import random
import threading
import time

from pymongo import MongoClient, ReadPreference
from pymongo.errors import DuplicateKeyError, PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

import config as C

WC = WriteConcern(w="majority", j=True, wtimeout=5000)


def worker(campus, run, stop_at, rows, lock):
    client = MongoClient(C.MONGO_URI)
    db = client[C.DB_NAME]
    req = db.get_collection("requests", write_concern=WC)
    students = [d["_id"] for d in db.students.find({"campus": campus}, {"_id": 1}).limit(2000)]
    courses = [d["_id"] for d in db.courses.find({"campus": campus}, {"_id": 1})]
    rng = random.Random(hash((run, campus)))
    seq = 0
    while time.time() < stop_at:
        seq += 1
        sid = rng.choice(students)
        is_reg = seq % 5 == 0
        op_id = f"{run}-{campus}-{seq}"
        t0 = time.time()
        status, err = "ok", ""
        try:
            if not is_reg:
                req.insert_one({"_id": op_id, "sid": sid, "campus": campus, "cid": rng.choice(courses),
                                "semester": "T1", "type": "add", "run": run, "seq": seq, "ts": t0})
            else:
                cid = rng.choice(courses)

                def txn(s):
                    if db.courses.find_one_and_update({"_id": cid, "$expr": {"$lt": ["$enrolled", "$capacity"]}},
                                                      {"$inc": {"enrolled": 1}}, session=s) is None:
                        return "rejected"
                    db.enrollments.insert_one({"_id": op_id, "sid": sid, "campus": campus, "cid": cid,
                                               "semester": "T1-" + run, "grade": None, "status": "registered",
                                               "src": "t1", "run": run, "seq": seq}, session=s)
                    return "ok"
                with client.start_session() as s:
                    status = s.with_transaction(txn, read_concern=ReadConcern("majority"), write_concern=WC,
                                                read_preference=ReadPreference.PRIMARY)
        except DuplicateKeyError:
            status = "ok"            # a retried write that had already been applied
        except PyMongoError as e:
            status, err = "error", type(e).__name__
        t1 = time.time()
        with lock:
            rows.append([campus, "register" if is_reg else "insert", op_id, round(t0, 3), round(t1, 3), status, err])
        if status == "error":
            time.sleep(0.2)          # do not spin while the shard has no primary
    client.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--duration", type=int, default=90)
    a = ap.parse_args()
    os.makedirs("logs", exist_ok=True)
    stop_at = time.time() + a.duration
    rows, lock = [], threading.Lock()
    threads = [threading.Thread(target=worker, args=(c, a.run, stop_at, rows, lock)) for c in C.CAMPUSES]
    print(f"[{time.strftime('%H:%M:%S')}] writing for {a.duration} s with 3 threads (M, L, F)", flush=True)
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    rows.sort(key=lambda r: r[3])
    with open(f"logs/{a.run}_ops.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["campus", "op", "id", "t_start", "t_end", "status", "error"])
        w.writerows(rows)
    print(f"[{time.strftime('%H:%M:%S')}] done: {len(rows)} operations -> logs/{a.run}_ops.csv", flush=True)


if __name__ == "__main__":
    main()
