// Shard distribution evidence (also used in the live demo):
//   docker compose -f docker-compose.cluster.yml exec mongos mongosh --quiet /cluster/show-distribution.js
db = db.getSiblingDB("riphah");

print("==== shards and zones ====");
db.adminCommand({listShards: 1}).shards.forEach(s => print(`${s._id}  ${s.host}  zones=${JSON.stringify(s.tags)}`));

print("\n==== zone ranges ====");
db.getSiblingDB("config").tags.find().sort({ns: 1, min: 1}).forEach(t =>
  print(`${t.ns.padEnd(20)} ${EJSON.stringify(t.min)} -> ${EJSON.stringify(t.max)}  zone=${t.tag}`));

for (const coll of ["enrollments", "students", "requests"]) {
  print(`\n==== ${coll}.getShardDistribution() ====`);
  printjson(db.getCollection(coll).getShardDistribution());
}

print("\n==== unsharded collections (live on the primary shard) ====");
const primary = db.getSiblingDB("config").databases.findOne({_id: "riphah"}).primary;
for (const coll of ["courses", "faculty_public", "faculty_payroll"]) {
  print(`${coll.padEnd(16)} ${String(db.getCollection(coll).countDocuments({})).padStart(6)} docs on ${primary}`);
}
