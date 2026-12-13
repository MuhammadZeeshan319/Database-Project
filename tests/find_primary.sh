#!/usr/bin/env bash
# Prints the current primary of a shard (rsM, rsL or rsF), e.g. for the live T1 demo:
#   bash tests/find_primary.sh rsL        ->  sL2
set -euo pipefail
export MSYS_NO_PATHCONV=1
rs=${1:?usage: find_primary.sh rsM|rsL|rsF}
p=${rs:2:1}
docker compose -f docker-compose.cluster.yml exec -T mongos mongosh --quiet \
  "mongodb://s${p}1:27017,s${p}2:27017,s${p}3:27017/?replicaSet=${rs}" \
  --eval "print(rs.status().members.find(m => m.stateStr === 'PRIMARY').name.split(':')[0])"
