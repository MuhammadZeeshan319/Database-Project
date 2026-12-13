#!/usr/bin/env bash
# T2 - network partition with w:1 versus w:"majority".
#   bash tests/t2_partition.sh 1          # or: majority
# Isolates the primary of rsM (where the critical operation's seat counters live) with
# `docker network disconnect` for PART seconds while the critical registration runs against it,
# reconnects it, waits until it has rejoined, then counts which acknowledged registrations survived.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
DC="docker compose -f docker-compose.cluster.yml"
W=${1:?usage: t2_partition.sh 1|majority}
PART=${PART:-35}; BEFORE=${BEFORE:-10}
NET=riphah-cluster_default
run="t2_w${W}_$(date +%H%M%S)"
mkdir -p logs
log="logs/${run}.log"

primary=$(bash tests/find_primary.sh rsM | tr -d '\r')
c="riphah-cluster-${primary}-1"
echo "[$(date +%T)] rsM primary is $primary; run $run; writeConcern w:$W" | tee "$log"
docker cp tests/t2_writer.js "$c:/tmp/t2_writer.js"
docker exec -d "$c" sh -c "mongosh --quiet mongodb://localhost:27017/?directConnection=true --eval \"const W='$W', RUN='$run', DUR=$((BEFORE + PART));\" /tmp/t2_writer.js > /tmp/$run.ops 2>&1"
sleep "$BEFORE"
echo "[$(date +%T)] docker network disconnect $NET $c   (isolated for $PART s)" | tee -a "$log"
docker network disconnect "$NET" "$c"
t_disc=$(date +%s)
sleep 15
echo "[$(date +%T)] majority side: new primary is $(bash tests/find_primary.sh rsM | tr -d '\r')" | tee -a "$log"
echo "[$(date +%T)] isolated node thinks it is: $(docker exec "$c" mongosh --quiet --eval 'db.hello().isWritablePrimary ? "PRIMARY" : "SECONDARY"')" | tee -a "$log"
rem=$((t_disc + PART - $(date +%s))); [ "$rem" -gt 0 ] && sleep "$rem"
echo "[$(date +%T)] docker network connect $NET $c" | tee -a "$log"
docker network connect --alias "$primary" "$NET" "$c"
sleep 3
docker cp "$c:/tmp/$run.ops" "logs/${run}_ops.csv"
echo "[$(date +%T)] waiting for $primary to rejoin and roll back..." | tee -a "$log"
for i in $(seq 1 60); do
  st=$(docker exec "$c" mongosh --quiet --eval 'db.hello().secondary ? "SECONDARY" : (db.hello().isWritablePrimary ? "PRIMARY" : "OTHER")' 2>/dev/null | tr -d '\r')
  [ "$st" = "SECONDARY" ] && break; sleep 2
done
sleep 5
echo "[$(date +%T)] $primary is $st; rollback files: $(docker exec "$c" sh -c 'ls -R /data/db/rollback 2>/dev/null | grep -c bson' || echo 0)" | tee -a "$log"
$DC run --rm -T tools python src/t2_verify.py --run "$run" --w "$W" --isolated "$primary" --disconnect-epoch "$t_disc" --seconds "$PART" 2>&1 \
  | grep -v Container | tee -a "$log"
