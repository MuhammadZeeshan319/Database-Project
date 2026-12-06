#!/usr/bin/env bash
# Samples container CPU and memory every 5 s while a benchmark runs (run on the host).
# Usage: bash src/sample_cpu.sh results/baseline_docker_stats.csv
out=${1:-results/docker_stats.csv}
echo "time,container,cpu_pct,mem" > "$out"
while true; do
  docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' \
    | sed "s/^/$(date +%H:%M:%S),/; s/%//" >> "$out"
  sleep 5
done
