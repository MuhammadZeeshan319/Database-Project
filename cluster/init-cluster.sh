#!/usr/bin/env bash
# Builds the cluster topology. Run automatically by the `init` service; safe to run again.
#   1. initiate the config server replica set (1 member) and the three shard replica sets (3 each)
#   2. wait for each to elect a primary
#   3. add the three shards to the cluster through mongos
#   4. tag each shard with its campus zone
# The data layout (which collections are sharded, zone ranges) is applied by
# src/generate.py when it loads the data through mongos - see src/sharding.py.
set -euo pipefail

initiate() {          # initiate <rsName> <isConfigServer> <host1> [host2 ...]
  local rs=$1 cfg=$2; shift 2
  local members="" i=0
  for h in "$@"; do
    members+="{_id: $i, host: '$h:27017', priority: $([ $i -eq 0 ] && echo 2 || echo 1)},"
    i=$((i+1))
  done
  mongosh --quiet "mongodb://$1:27017/?directConnection=true" --eval "
    try { rs.status(); print('$rs: already initiated'); }
    catch (e) {
      rs.initiate({_id: '$rs', configsvr: $cfg, members: [$members]});
      print('$rs: initiated with members $*');
    }"
}

wait_primary() {      # wait_primary <rsName> <anyMember>
  mongosh --quiet "mongodb://$2:27017/?directConnection=true" --eval "
    for (let i = 0; i < 120; i++) {
      const p = rs.status().members.find(m => m.stateStr === 'PRIMARY');
      if (p) { print('$1: primary is ' + p.name); quit(0); }
      sleep(1000);
    }
    print('$1: no primary after 120 s'); quit(1);"
}

initiate cfgrs true  cfg1            # one member: see docker-compose.cluster.yml
initiate rsM   false sM1  sM2  sM3
initiate rsL   false sL1  sL2  sL3
initiate rsF   false sF1  sF2  sF3

wait_primary cfgrs cfg1
wait_primary rsM   sM1
wait_primary rsL   sL1
wait_primary rsF   sF1

echo "waiting for mongos..."
until mongosh --quiet "mongodb://mongos:27017" --eval "db.adminCommand('ping').ok" >/dev/null 2>&1; do sleep 2; done

mongosh --quiet "mongodb://mongos:27017" --eval "
  const have = db.adminCommand({listShards: 1}).shards.map(s => s._id);
  const shards = [
    ['rsM', 'rsM/sM1:27017,sM2:27017,sM3:27017', 'MAIN'],
    ['rsL', 'rsL/sL1:27017,sL2:27017,sL3:27017', 'LAHORE'],
    ['rsF', 'rsF/sF1:27017,sF2:27017,sF3:27017', 'FAISALABAD'],
  ];
  for (const [name, conn, zone] of shards) {
    if (!have.includes(name)) { sh.addShard(conn); print('added shard ' + name); }
    else { print('shard ' + name + ' already added'); }
    sh.addShardToZone(name, zone);
    print('  ' + name + ' -> zone ' + zone);
  }
  print('shards: ' + db.adminCommand({listShards: 1}).shards.map(s => s._id + ' ' + JSON.stringify(s.tags)).join(', '));
"
echo "cluster ready"
