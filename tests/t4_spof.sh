#!/usr/bin/env bash
# T4 bonus - test the two single points of failure: the 1-member config server and the single mongos.
#   bash tests/t4_spof.sh
# Phases: healthy -> config server killed -> mongos restarted while config is down -> recovered.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
DC="docker compose -f docker-compose.cluster.yml"
mkdir -p logs
log="logs/t4_spof_$(date +%H%M%S).log"
probe() { $DC run --rm -T tools python src/t4_probe.py "$@" 2>&1 | grep -v "Container\|level=warn" | tee -a "$log"; }

echo "[$(date +%T)] phase 1: healthy cluster" | tee "$log"
probe --phase healthy --seconds 20 --admin

echo "[$(date +%T)] phase 2: docker compose kill cfg1 (the only config server)" | tee -a "$log"
$DC kill cfg1 2>&1 | tail -1
probe --phase config_down --seconds 20 --admin

echo "[$(date +%T)] phase 3: restart mongos while the config server is still down" | tee -a "$log"
$DC restart mongos 2>&1 | tail -1
sleep 10
probe --phase config_down_mongos_restarted --seconds 20

echo "[$(date +%T)] phase 4: start cfg1 again" | tee -a "$log"
$DC start cfg1 2>&1 | tail -1
for i in $(seq 1 60); do
  $DC exec -T mongos mongosh --quiet --eval "db.getSiblingDB('riphah').students.findOne() ? 'ok' : ''" 2>/dev/null | grep -q ok && break
  sleep 3
done
echo "[$(date +%T)] mongos serves data again after $((i * 3)) s" | tee -a "$log"
probe --phase recovered --seconds 20
