# Riphah Distributed Database — Design, Build, and Break a Distributed Database

Advanced Database Systems project. Team: Muhammad Zeeshan (56038), Farhan Ahmed (56193), Subhan Ahmed (55572).

Scenario: Riphah International University's student, enrollment, course and faculty data for three
campuses (Main, Lahore, Faisalabad). This deliverable measures a **single-node MongoDB baseline**
and presents the **design** of the sharded, replicated cluster that is built in Deliverable 2.

## Repository layout

| Path | What it is |
|---|---|
| `docker-compose.yml` | Single MongoDB 7.0 node (one-member replica set `rs0`, 2 CPU / 2 GB) and a `tools` container |
| `tools/` | Dockerfile for the Python tools container (pymongo) |
| `requirements-chart.txt` | matplotlib, for drawing the chart on the host |
| `src/config.py` | Data sizes, seed, workload mix — shared by everything |
| `src/generate.py` | Reproducible data generator (seed 42) — **272,100 documents** |
| `src/workload.py` | The workload (one process per client) — reused unchanged for the cluster |
| `src/run_benchmark.py` | Runs 1, 4, 8, 16 clients × 60 s × 3 repeats, writes CSVs |
| `src/plot_results.py` | Draws the throughput / latency chart |
| `src/sample_cpu.sh` | Optional: samples container CPU during a run (run on the host) |
| `results/` | `baseline.csv` (results table), `baseline_runs.csv`, `baseline_by_op.csv`, `baseline_chart.png`, `baseline_docker_stats.csv` |
| `docs/` | `Part A Report` and `Part A Presentation` (`.docx`/`.pptx` + PDF), design diagram; `Final Report` and `Final Presentation` combine Parts A, B and C |

## Run it from a clean clone

Requirements: Docker Desktop (Compose v2). Python with matplotlib on the host is needed only to redraw the chart.

```bash
git clone https://github.com/MuhammadZeeshan319/Database-Project.git
cd Database-Project

# 1. start MongoDB (the healthcheck initiates the one-member replica set)
docker compose up -d
docker compose ps            # wait until riphah-mongo shows "(healthy)"

# 2. build the tools image and load the data (about 1 minute)
docker compose build tools
docker compose run --rm tools python src/generate.py

# 3. run the baseline benchmark (4 client counts x 3 repeats x 70 s = about 15 minutes)
docker compose run --rm tools python src/run_benchmark.py --label baseline

# 4. draw the chart (host Python 3.10+)
pip install -r requirements-chart.txt
python src/plot_results.py baseline
```

Quick check (about 1 minute): `docker compose run --rm tools python src/run_benchmark.py --label smoke --duration 10 --warmup 2 --repeats 1`

To start again from nothing: `docker compose down -v`.

## Data

| Collection | Documents | Notes |
|---|---:|---|
| `students` | 30,000 | Main 15,000 / Lahore 9,000 / Faisalabad 6,000; `_id` = SID |
| `enrollments` | 240,000 | 8 per student over 4 past semesters; 20 % of courses at another campus |
| `courses` | 900 | Catalog plus seat count for the current semester (capacity 100) |
| `faculty_public` | 600 | Directory fragment (name, dept, campus, phone, email) |
| `faculty_payroll` | 600 | Sensitive fragment (salary, bank account) — synthetic values |
| **Total** | **272,100** | |

## Workload (identical for baseline and cluster)

| Operation | Share | MongoDB operation | Write setting |
|---|---:|---|---|
| Q2 — student's enrollments by key | 65 % | `find({campus, sid})` on `enrollments` | — |
| Q4 — directory / catalog lookup by key | 10 % | `find_one({_id})` on `faculty_public` or `courses` | — |
| Registration request (insert) | 15 % | `insert_one` into `requests` | `w:1` |
| **Critical: register in a course** | 10 % | transaction: take a seat if `enrolled < capacity`, then insert the enrollment | `w:"majority", j:true, wtimeout:5000`, read concern `majority` |

Each client is a separate process with its own connection running a closed loop (no think time).
Each run has a 10 s warm-up that is not measured, then 60 s measured. Before every run the database is
reset to the same state (requests and benchmark enrollments deleted, seat counts set to 0).

## Baseline results (results/baseline.csv)

Measured on an Intel Core i5-5300U laptop (2 cores / 4 threads), Docker Desktop VM with 4 vCPU / 4 GB.
Mean of 3 repeats, 60 s each.

| Clients | Throughput (ops/s) ± sd | Avg latency (ms) | p95 (ms) | p99 (ms) |
|---:|---:|---:|---:|---:|
| 1 | 217.2 ± 67.1 | 4.95 | 16.00 | 47.38 |
| 4 | 403.1 ± 42.6 | 9.99 | 39.15 | 111.63 |
| 8 | 310.8 ± 76.2 | 26.78 | 134.50 | 304.37 |
| 16 | 415.4 ± 26.2 | 38.58 | 162.57 | 357.07 |

![Baseline chart](results/baseline_chart.png)

Throughput saturates at about 400 ops/s from 4 clients; MongoDB and the load generator together fill the
laptop's two cores. The critical registration transaction is 10 % of operations but about 49 % of client
waiting time. Numbers depend on the machine: re-running on different hardware will give different values.

## Deliverable 2: the sharded cluster

| Path | What it is |
|---|---|
| `docker-compose.cluster.yml` | 3 shards x 3-member replica sets (rsM, rsL, rsF), 1-member config server replica set, `mongos` (host port 27020), one-shot `init`, `tools` |
| `cluster/init-cluster.sh` | Initiates the replica sets, adds the shards, tags each shard with its campus zone |
| `cluster/show-distribution.js` | Shards, zone ranges and `getShardDistribution()` (also used in the live demo) |
| `src/sharding.py` | Applied by `generate.py` when connected to `mongos`: primary shard rsM, `{campus, sid}` shard keys, one zone range per campus |
| `src/verify_replication.py` | Counts every collection directly on every member of every shard |
| `src/explain_routing.py` | `explain()` of targeted and scatter-gather queries through `mongos` |
| `src/probe_latency.py` | Single-client probe: router hop, `w:1` vs `w:"majority"`, single-shard vs cross-shard registration |
| `src/compare.py` | Baseline-versus-cluster table (`results/comparison.csv`, `comparison_by_op.csv`) |
| `docs/Part B Report.pdf`, `docs/Part B Presentation.pptx` | Build report (2 pages + cover) and slides (8); generators `docs/build/build_reports.js` and `build_presentations.js` |

Stop the baseline first (`docker compose down`); both use a lot of the laptop. Then:

```bash
# 1. start the cluster; the init service sets up replica sets, shards and zones (about 1 minute)
docker compose -f docker-compose.cluster.yml up -d
docker logs riphah-cluster-init-1          # ends with "cluster ready"

# 2. load the same 272,100 documents through mongos (shards the empty collections first)
docker compose -f docker-compose.cluster.yml run --rm tools python src/generate.py

# 3. evidence: distribution, replication, routing, latency probe
docker compose -f docker-compose.cluster.yml exec mongos mongosh --quiet /cluster/show-distribution.js
docker compose -f docker-compose.cluster.yml run --rm tools python src/verify_replication.py
docker compose -f docker-compose.cluster.yml run --rm tools python src/explain_routing.py
docker compose -f docker-compose.cluster.yml run --rm tools python src/probe_latency.py --label cluster

# 4. the identical benchmark (about 25 minutes on the test laptop), comparison and chart
docker compose -f docker-compose.cluster.yml run --rm tools python src/run_benchmark.py --label cluster
python src/compare.py
python src/plot_results.py baseline cluster
```

To start again from nothing: `docker compose -f docker-compose.cluster.yml down -v`.

**Deviation from the design:** the config server replica set has one member instead of three. On the 8 GB test
laptop 13 mongo processes made the Docker VM swap and the Docker engine crash. The Docker VM was also capped at
3 GB in `%USERPROFILE%\.wslconfig` so that Windows keeps enough memory.

### Results (results/comparison.csv)

| Clients | Baseline ops/s | Cluster ops/s | Baseline avg / p95 ms | Cluster avg / p95 ms |
|---:|---:|---:|---:|---:|
| 1 | 217.2 | 20.0 | 5.0 / 16.0 | 51.7 / 220.2 |
| 4 | 403.1 | 41.3 | 10.0 / 39.1 | 99.9 / 429.5 |
| 8 | 310.8 | 46.6 | 26.8 / 134.5 | 178.0 / 788.5 |
| 16 | 415.4 | 31.3 | 38.6 / 162.6 | 637.8 / 2020.8 |

![Baseline vs cluster](results/baseline_vs_cluster_chart.png)

Distribution is 50 / 30 / 20 % (Main / Lahore / Faisalabad), as the campus zones require. All three members
of every shard hold identical counts. Q2 is routed to one shard; the course roster and any query without
`campus` are scatter-gather. The cluster is about 10 times slower on one laptop: router hop (7.3 vs 2.6 ms),
majority acknowledgement (23 vs 6 ms), two-phase commit for the 50 % of registrations that are cross-shard
(152 vs 27 ms), and 11 mongo processes sharing 2 CPU cores, which also caused elections with nothing killed
(`results/cluster_elections.csv`). See the build report for the full analysis.

## Deliverable 3: break it and prove it

All tests run against the running cluster from Deliverable 2 (`docker compose -f docker-compose.cluster.yml up -d`
and the data loaded). Run them from the repository root in Git Bash. Raw per-operation logs go to `logs/`,
summaries to `results/`.

| Test | Command | Result file |
|---|---|---|
| Find a shard's primary (live demo) | `bash tests/find_primary.sh rsL` | |
| **T1** kill a shard primary under load | `bash tests/t1_primary_failure.sh rsL` (or `rsM`, `rsF`) | `results/t1_results.csv`, `logs/t1_*` |
| **T2** partition, w:1 vs w:"majority" | `bash tests/t2_partition.sh 1` then `bash tests/t2_partition.sh majority` | `results/t2_results.csv`, `logs/t2_*` |
| **T3** 8 clients race for the last seat | `docker compose -f docker-compose.cluster.yml run --rm tools python src/t3_last_seat.py --mode safe` (and `--mode unsafe`) | `results/t3_results.csv`, `logs/t3_*` |
| **T4** config server and mongos as single points of failure | `bash tests/t4_spof.sh` | `results/t4_results.csv`, `logs/t4_*` |
| Seat rule after all tests | `docker compose -f docker-compose.cluster.yml run --rm tools python src/check_invariants.py` | `results/invariants_after_tests.csv` |

Results on the test laptop:

- **T1:** 0 of 3,326 acknowledged writes lost when the primary of rsL or rsM was killed. The longest pause on the
  killed shard was 16.9 s (rsL) and 21.0 s (rsM). Killing rsL did not disturb Main or Faisalabad; killing rsM paused
  every campus, because every registration updates a course, and courses live on rsM.
- **T2:** with `w:1` the isolated primary acknowledged registrations for 9.8 s, and 332 acknowledged registrations
  were rolled back when it rejoined. With `w:"majority"` nothing was acknowledged during the partition and 0 were lost.
- **T3:** with the conditional atomic update, exactly 1 of 8 clients won the last seat in each of 20 rounds; with
  read-check-write, 120 students got 20 seats (100 oversold) and the counter still showed the courses as full.
- **T4:** with the config server down, reads and writes through mongos failed and sharding timed out; a mongos
  restarted while it was down never served again. Recovery took 6 s after the config server restarted.
- After all tests, all 900 courses satisfy `enrolled <= capacity` and `enrolled` = number of registrations.

Documents: `docs/Part C Report.pdf` (5 pages with cover, includes the scorecard),
`docs/Part C Presentation.pptx` (8 slides), `docs/Part C Individual Reflections.docx` (one section per member).

## Combined documents

`docs/Final Report.pdf` (12 pages: all of Parts A, B and C) and `docs/Final Presentation.pptx`
(23 slides: all three decks). Rebuild every report and deck with `node docs/build/build_reports.js`
and `node docs/build/build_presentations.js`.

## Contributors

- Muhammad Zeeshan (56038)
- Farhan Ahmed (56193)
- Subhan Ahmed (55572)
