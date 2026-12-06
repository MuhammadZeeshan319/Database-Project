"""The Riphah workload: one client = one process running a closed loop of operations.

The same file is used for the single-node baseline and for the sharded cluster;
only MONGO_URI changes.
"""
import random
import time
from array import array

from pymongo import MongoClient, ReadPreference
from pymongo.errors import DuplicateKeyError, PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

import config as C

OPS = [name for name, _ in C.OP_MIX]
WEIGHTS = [w for _, w in C.OP_MIX]
# status codes stored per operation
OK, REJECTED, ERROR = 0, 1, 2


def _load_keys(db):
    students = [(d["_id"], d["campus"]) for d in db.students.find({}, {"campus": 1})]
    courses = {c: [] for c in C.CAMPUSES}
    for d in db.courses.find({}, {"campus": 1}):
        courses[d["campus"]].append(d["_id"])
    fids = [d["_id"] for d in db.faculty_public.find({}, {"_id": 1})]
    return students, courses, fids


def _pick_course(rng, campus, courses):
    if rng.random() < C.ELECTIVE_ELSEWHERE:
        campus = rng.choice([c for c in C.CAMPUSES if c != campus])
    return rng.choice(courses[campus])


# ---------------- operations ----------------
def op_read_enrollments(ctx, rng):
    sid, campus = rng.choice(ctx["students"])
    # The application knows the student's home campus, so the query carries the
    # full shard key {campus, sid} and is routed to one shard in the cluster.
    list(ctx["db"].enrollments.find({"campus": campus, "sid": sid},
                                    {"_id": 0, "cid": 1, "semester": 1, "grade": 1}))
    return OK


def op_read_catalog(ctx, rng):
    if rng.random() < 0.5:
        ctx["db"].faculty_public.find_one({"_id": rng.choice(ctx["fids"])},
                                          {"name": 1, "dept": 1, "email": 1})
    else:
        campus = rng.choice(C.CAMPUSES)
        ctx["db"].courses.find_one({"_id": rng.choice(ctx["courses"][campus])})
    return OK


def op_insert_request(ctx, rng):
    sid, campus = rng.choice(ctx["students"])
    ctx["requests_w1"].insert_one({
        "sid": sid, "campus": campus, "cid": _pick_course(rng, campus, ctx["courses"]),
        "semester": C.CURRENT_SEMESTER, "type": rng.choice(["add", "add", "add", "drop"]),
        "ts": time.time()})
    return OK


def op_register(ctx, rng):
    """CRITICAL operation: take a seat and record the enrollment atomically."""
    db = ctx["db"]
    sid, campus = rng.choice(ctx["students"])
    cid = _pick_course(rng, campus, ctx["courses"])

    def txn(session):
        seat = db.courses.find_one_and_update(
            {"_id": cid, "$expr": {"$lt": ["$enrolled", "$capacity"]}},
            {"$inc": {"enrolled": 1}}, session=session)
        if seat is None:
            return REJECTED            # course full: business rejection, nothing written
        db.enrollments.insert_one({"sid": sid, "campus": campus, "cid": cid,
                                   "semester": C.CURRENT_SEMESTER, "grade": None,
                                   "status": "registered", "src": "bench"}, session=session)
        return OK

    try:
        with ctx["client"].start_session() as s:
            return s.with_transaction(
                txn,
                read_concern=ReadConcern("majority"),
                write_concern=WriteConcern(w="majority", j=True, wtimeout=5000),
                read_preference=ReadPreference.PRIMARY)
    except DuplicateKeyError:
        return REJECTED                # already registered in this course


OP_FUNCS = [op_read_enrollments, op_read_catalog, op_insert_request, op_register]


# ---------------- client process ----------------
def client_process(wid, uri, seed, warmup, duration, barrier, out_q):
    client = MongoClient(uri, maxPoolSize=4)
    db = client[C.DB_NAME]
    students, courses, fids = _load_keys(db)
    ctx = {"client": client, "db": db, "students": students, "courses": courses, "fids": fids,
           "requests_w1": db.get_collection("requests", write_concern=WriteConcern(w=1))}
    rng = random.Random(seed * 1000 + wid)
    idx = list(range(len(OPS)))

    barrier.wait()                         # all clients start together
    start = time.perf_counter()
    measure_from = start + warmup
    stop = measure_from + duration
    op_ids, statuses, lat_ms = array("b"), array("b"), array("d")

    while True:
        now = time.perf_counter()
        if now >= stop:
            break
        k = rng.choices(idx, WEIGHTS)[0]
        try:
            st = OP_FUNCS[k](ctx, rng)
        except PyMongoError:
            st = ERROR
        end = time.perf_counter()
        if now >= measure_from:
            op_ids.append(k)
            statuses.append(st)
            lat_ms.append((end - now) * 1000.0)

    client.close()
    out_q.put((wid, op_ids.tobytes(), statuses.tobytes(), lat_ms.tobytes()))
