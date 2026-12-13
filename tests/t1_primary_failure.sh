#!/usr/bin/env bash
# T1 - primary failure under load.
#   bash tests/t1_primary_failure.sh rsL [duration_s] [kill_after_s]
# 1. finds the shard's current primary, 2. starts the T1 writer through mongos (3 campus threads),
# 3. kills the primary with `docker compose kill` mid-run, 4. after the run restarts the node,
# 5. verifies acknowledged vs stored writes and the longest pause. Raw logs go to logs/.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
DC="docker compose -f docker-compose.cluster.yml"
rs=${1:?usage: t1_primary_failure.sh rsM|rsL|rsF [duration] [kill_after]}
dur=${2:-90}; kill_after=${3:-30}
run="t1_${rs}_$(date +%H%M%S)"
mkdir -p logs
log="logs/${run}.log"

primary=$(bash tests/find_primary.sh "$rs" | tr -d '\r')
echo "[$(date +%T)] $rs primary is $primary; run $run" | tee "$log"
docker rm -f riphah-t1 >/dev/null 2>&1 || true
$DC run -d --name riphah-t1 tools python src/t1_writer.py --run "$run" --duration "$dur" >/dev/null
sleep "$kill_after"
echo "[$(date +%T)] docker compose kill $primary" | tee -a "$log"
$DC kill "$primary" 2>&1 | tail -1
kill_time=$(docker inspect -f '{{.State.FinishedAt}}' "riphah-cluster-${primary}-1")
echo "[$(date +%T)] killed at $kill_time (container clock, UTC)" | tee -a "$log"
sleep 15
echo "[$(date +%T)] new primary: $(bash tests/find_primary.sh "$rs" | tr -d '\r')" | tee -a "$log"
while [ "$(docker inspect -f '{{.State.Status}}' riphah-t1)" = "running" ]; do sleep 3; done
docker logs riphah-t1 2>&1 | grep -v Container | tee -a "$log"
docker rm riphah-t1 >/dev/null
echo "[$(date +%T)] restarting $primary (it rejoins as a secondary)" | tee -a "$log"
$DC start "$primary" 2>&1 | tail -1
$DC run --rm -T tools python src/t1_verify.py --run "$run" --shard "$rs" --killed "$primary" --kill-time "$kill_time" 2>&1 \
  | grep -v "Container" | tee -a "$log"
