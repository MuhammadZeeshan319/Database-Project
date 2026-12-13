// T2 writer: the critical registration, run INSIDE the shard primary's container against localhost,
// so the client stays connected to the old primary when that container is cut off from the network
// (like an application server stuck on the same side of the partition).
// Variables set by tests/t2_partition.sh with --eval:  W ("1" or "majority"), RUN, DUR (seconds)
const wc = W === "majority" ? { w: "majority", j: true, wtimeout: 5000 } : { w: 1 };
const rc = W === "majority" ? { level: "majority" } : { level: "local" };
const cids = db.getSiblingDB("riphah").courses.find({ campus: "M" }, { _id: 1 }).toArray().map((c) => c._id);
const end = Date.now() + DUR * 1000;
let seq = 0;
while (Date.now() < end) {
  seq++;
  const cid = cids[seq % cids.length];
  const t0 = Date.now();
  const s = db.getMongo().startSession();
  try {
    const sdb = s.getDatabase("riphah");
    s.startTransaction({ readConcern: rc, writeConcern: wc });
    const seat = sdb.courses.findOneAndUpdate({ _id: cid, $expr: { $lt: ["$enrolled", "$capacity"] } }, { $inc: { enrolled: 1 } });
    if (seat === null) { s.abortTransaction(); print(`REJECT,${seq},${t0},${Date.now()}`); continue; }
    sdb.enrollments.insertOne({ _id: `${RUN}-${seq}`, sid: 990000 + seq, campus: "M", cid, semester: RUN,
      grade: null, status: "registered", src: "t2", run: RUN, seq });
    s.commitTransaction();
    print(`ACK,${seq},${t0},${Date.now()}`);
  } catch (e) {
    try { s.abortTransaction(); } catch (e2) { }
    print(`ERR,${seq},${t0},${Date.now()},${e.codeName || e.name}`);
    sleep(300);
  } finally {
    s.endSession();
  }
}
