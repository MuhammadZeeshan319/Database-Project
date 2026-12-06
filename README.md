# Riphah Distributed Database — Deliverable 1: Design & Baseline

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
| `docs/` | Design document and slides (`.docx`/`.pptx` + PDF), design diagram |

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

## Contributors

- Muhammad Zeeshan (56038)
- Farhan Ahmed (56193)
- Subhan Ahmed (55572)
