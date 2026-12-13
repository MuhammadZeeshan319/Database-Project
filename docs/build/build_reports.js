// Builds all reports in one style (Times New Roman, all black, page border, centred page number):
//   docs/Part A Report.docx, docs/Part B Report.docx, docs/Part C Report.docx, docs/Final Report.docx
//   node docs/build/build_reports.js <repo>        (needs the `docx` npm package)
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, AlignmentType, HeadingLevel,
  WidthType, ShadingType, BorderStyle, LevelFormat, Footer, PageNumber, PageBreak, ExternalHyperlink,
} = require("docx");

const REPO = process.argv[2];
const REPO_URL = "https://github.com/MuhammadZeeshan319/Database-Project";
const NOTES = JSON.parse(fs.readFileSync(path.join(__dirname, "doc_notes_d1.json"), "utf8"));
const readCsv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(REPO, "results", f), "utf8").trim().split(/\r?\n/);
  const k = h.split(",");
  return rows.map((r) => Object.fromEntries(r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, k.length)
    .map((v, i) => [k[i], v.replace(/,$/, "").replace(/^"|"$/g, "")])));
};

// ---------------- style helpers ----------------
const FONT = "Times New Roman", BLACK = "000000";
const border = { style: BorderStyle.SINGLE, size: 4, color: BLACK };
const borders = { top: border, bottom: border, left: border, right: border };
const run = (t, o = {}) => new TextRun({ text: t, font: FONT, size: 24, color: BLACK, ...o });
const rich = (s, o = {}) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((p) =>
  p.startsWith("**") ? run(p.slice(2, -2), { ...o, bold: true }) : p.startsWith("`") ? run(p.slice(1, -1), o) : run(p, o));
const P = (s, o = {}) => new Paragraph({ children: rich(s), alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 240 }, ...o });
const B = (s) => new Paragraph({ children: rich(s), alignment: AlignmentType.JUSTIFIED, numbering: { reference: "b", level: 0 }, spacing: { after: 30, line: 240 } });
const caption = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [run(t, { italics: true, size: 22 })] });
const gap = () => new Paragraph({ spacing: { after: 40 }, children: [] });
function table(widths, header, rows, opts = {}) {
  const cell = (txt, i, head) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA },
    shading: head ? { fill: "D9D9D9", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 20, bottom: 20, left: 70, right: 70 },
    children: [new Paragraph({ alignment: (opts.right || []).includes(i) && !head ? AlignmentType.RIGHT : AlignmentType.LEFT,
      children: rich(String(txt), { bold: head || undefined }) })],
  });
  return new Table({ width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: header.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false)) }))] });
}
const img = (file, w, h) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 20 },
  children: [new ImageRun({ type: "png", data: fs.readFileSync(path.join(REPO, file)), transformation: { width: w, height: h } })] });
const f = (v, d = 1) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k]), 0);

// cover in the layout of the team's Part A report
const C = (t, size, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: o.after ?? 80 },
  children: [run(t, { size, bold: o.bold })] });
function cover(subtitle) {
  return [
    C("Riphah Distributed Database", 40, { bold: true, after: 40 }),
    C(subtitle, 36, { after: 360 }),
    C("Advanced Database Systems", 36, { after: 360 }),
    C("Group Members:", 32, { after: 120 }),
    C("Muhammad Zeeshan (56038)", 28), C("Farhan Ahmed (56193)", 28), C("Subhan Ahmed (55572)", 28, { after: 480 }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [run("Github Link : ", { size: 28 }),
      new ExternalHyperlink({ link: REPO_URL, children: [run(REPO_URL, { size: 28, underline: {} })] })] }),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}
const H = (pre) => (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(pre + t)] });
const partTitle = (t) => new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun(t)] });

// ---------------- Part A: design and baseline ----------------
function partA(pre = "") {
  const H1 = H(pre);
  const summary = readCsv("baseline.csv"), byOp = readCsv("baseline_by_op.csv");
  const reg16 = byOp.find((r) => r.clients === "16" && r.operation === "register");
  const read16 = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments");
  return [
    H1("1. Scenario and workload"),
    P("Riphah keeps all academic data on one server at the Main campus. In registration week that server is overloaded and Lahore and Faisalabad wait on wide-area round trips for every request. The data is 30,000 students (Main 15,000, Lahore 9,000, Faisalabad 6,000), 240,000 enrollment records, 900 courses and 600 faculty members. Most traffic is a student opening their own enrollments and grades (Q2, about 5,000 a day), then the faculty directory (Q4, about 2,000 a day) and class rosters (Q3, about 300 a day)."),
    P("**Critical operation: course registration.** A student takes one seat in a course offering and the enrollment is recorded. Both must happen or neither: a seat without an enrollment wastes capacity, and an enrollment without a seat overbooks the class. Once the student is told \"registered\", the record must never be lost."),
    table([3500, 900, 5238], ["Operation (MongoDB call)", "Share", "Why this share"], [
      ["Q2: a student's enrollments, by key  `find({campus, sid})`", "65%", "Q2 is about 5,000 of 7,300 daily requests (68%). It is the query the design must make fast."],
      ["Q4: directory or catalog lookup, by key  `find_one({_id})`", "10%", "About 2,000 a day, but small and read-mostly, so it is a lighter share of the load."],
      ["Registration request (insert, `w:1`)", "15%", "Registration week adds add/drop requests that a normal day does not have; this is the bulk write path."],
      ["**Critical: register** (transaction, `w:\"majority\"`)", "10%", "Seat check plus enrollment insert. Kept at 10% so its cost is visible without dominating."],
    ], { right: [1] }),
    P("We model **registration week** because that is when the current server fails. Q1, Q3, Q5 and Q6 each run 300 times a day or fewer, so they are left out of the timed mix. Each client runs the mix in a closed loop with no think time, which gives the maximum load the system can absorb.", { spacing: { before: 100, after: 100, line: 240 } }),

    H1("2. Data model and baseline environment"),
    table([2000, 1200, 6438], ["Collection", "Documents", "Fields and notes"], [
      ["students", "30,000", "`_id` (SID), campus, name, program, cgpa, status, email"],
      ["enrollments", "240,000", "sid, **campus**, cid, semester, grade. campus is copied from the student so an enrollment shares its student's shard key (the MongoDB form of our derived fragmentation ENROLL ⋉ STUDENT)."],
      ["courses", "900", "`_id` (CID), campus, title, credits, capacity (100), enrolled: the seat counter"],
      ["faculty_public / faculty_payroll", "600 + 600", "The vertical fragments from our design report: directory fields versus salary and bank account (synthetic)."],
      ["requests", "0 at start", "Registration requests written by the workload"],
    ], { right: [1] }),
    P("**Total 272,100 documents** from `src/generate.py` (seed 42: the same data on every run). Indexes: `{campus:1, sid:1}` on enrollments (the planned shard key), a unique `{sid, cid, semester}` that also makes a retried registration safe, and `{cid, semester}` for rosters.", { spacing: { before: 100, after: 100, line: 240 } }),
    P("**Environment.** `docker compose up -d` starts one `mongo:7.0` container limited to 2 CPUs and 2 GB (WiredTiger cache 1 GB). It runs as a **one-member replica set** so the critical operation can use a transaction and `w:\"majority\"`: the same code will run unchanged on the cluster. A separate `tools` container (Python 3.12, pymongo 4.10, its own 2 CPUs) runs the generator and the load script. The README gives the four commands that rebuild everything from a clean clone."),

    H1("3. Baseline benchmark"),
    P(`**Method.** Each client is a separate process with its own connection. For 1, 4, 8 and 16 clients we run a 10 s warm-up (not measured) and then 60 s measured. Before every run the database is reset (benchmark writes deleted, seat counters set to 0). The whole sweep is repeated 3 times, interleaved, and the table shows the mean of the repeats. Latency is timed per operation on the client; p95 is taken over every operation in a run. Container CPU was sampled every 5 s. Hardware: ${NOTES.hardware}.`),
    table([1300, 2338, 2000, 2000, 2000], ["Clients", "Throughput (ops/s) ± sd", "Avg latency (ms)", "p95 latency (ms)", "p99 latency (ms)"],
      summary.map((r) => [r.clients, `${f(r.throughput_ops_s)} ± ${f(r.throughput_stdev)}`, f(r.avg_latency_ms, 2), f(r.p95_latency_ms, 2), f(r.p99_latency_ms, 2)]),
      { right: [0, 1, 2, 3, 4] }),
    caption("Table 1. Baseline results (results/baseline.csv). Errors across all runs: " + summary.reduce((a, r) => a + Number(r.errors), 0) + "."),
    img("results/baseline_chart.png", 600, 229),
    caption("Figure 1. Baseline throughput and latency against the number of concurrent clients."),
    P(`**Critical operation versus reads (16 clients):** registration averages ${f(reg16.avg_latency_ms, 1)} ms (p95 ${f(reg16.p95_latency_ms, 1)} ms) against ${f(read16.avg_latency_ms, 1)} ms (p95 ${f(read16.p95_latency_ms, 1)} ms) for a Q2 read, because it is a transaction with two writes and waits for the journal (\`j:true\`).`),
    ...NOTES.bottleneck.map((t) => P(t)),

    H1("4. Targets (fixed before building)"),
    table([1900, 7738], ["Target", "Value and justification"], NOTES.targets),
    gap(),

    H1("5. Distributed design"),
    img("docs/design_diagram.png", 520, 293),
    caption("Figure 2. Planned cluster: three zone-sharded shards (one per campus), each a three-member replica set."),
    P("**Topology.** Three shards, one per campus. Each is a 3-member replica set (primary plus two secondaries), so a majority of 2 survives the loss of any one node. A 3-member config server replica set stores the chunk map, and `mongos` routes queries. In production each shard would sit at its campus; in our Compose file all 13 containers run on one host."),
    P("**Shard key: {campus: 1, sid: 1}** for students (`{campus:1, _id:1}`), enrollments and requests, with **zone sharding**: zone M = range [{campus:\"M\", sid:MinKey}, {campus:\"M\", sid:MaxKey}) is pinned to shard M, and the same for L and F. Reasons:"),
    B("It is our report's horizontal fragmentation by campus, and the derived fragmentation of ENROLL: a student and all of that student's enrollments sit on one shard."),
    B("Q2 (65% of the load) always carries campus and sid, so `mongos` sends it to **one shard** and one index range."),
    B("campus alone has only 3 values, which would give 3 chunks that can never split. Adding sid gives high cardinality, so chunks inside a zone can still split and balance."),
    B("Writes are spread over three primaries in proportion to campus size (50/30/20) instead of one primary. Weak point: Main carries half the data and load. Because the key starts with campus, a second Main shard can be added to zone M later."),
    P("**Rejected alternative: {cid: 1} (enrollments by course).** It would make Q3 rosters single-shard, but Q3 is 300 a day against 5,000 for Q2. With 20% of courses taken at other campuses, almost every student has enrollments on two or three shards, so Q2 would become a scatter-gather query. This is the trade-off our report made when it fragmented ENROLL by student. We also rejected **hashed {sid}**: it spreads data evenly, but it cannot keep a campus's data on that campus's shard, and Q1 would scatter to all shards.", { spacing: { before: 60, after: 100, line: 240 } }),
    P("**Unsharded collections.** courses (900 documents) and the two faculty fragments are too small to shard and live on the primary shard (Main). This also keeps payroll on Main only, as our report required."),
    P("**Replication and write settings.** Default heartbeat (2 s) and election timeout (10 s). The critical operation runs as a transaction with `writeConcern {w:\"majority\", j:true, wtimeout:5000}`, `readConcern \"majority\"` and read preference primary. Ordinary request inserts use `w:1`: a lost request can be resubmitted, and it keeps the bulk write path cheap. Q4 directory reads may use `nearest` secondaries, since slightly old directory data is acceptable, as in our report. About 20% of registrations are cross-shard (a Lahore student taking a Main course), so they commit with two-phase commit; we expect them to be the slowest operation and will measure them in Deliverable 2."),

    H1("6. Consistency stance (CAP) for the critical operation"),
    P("**We choose consistency over availability (CP) for registration.** In a partition, only the side holding a majority of a replica set can keep or elect a primary; a primary cut off on the minority side steps down within about 10 s. So:"),
    B("**Registrations that need the cut-off shard fail fast.** They wait at most 5 s (`wtimeout`), then the student sees \"registration unavailable, please retry\". No seat is promised that could later be rolled back."),
    B("**No acknowledged registration is lost.** `w:\"majority\"` means each acknowledged write is on at least 2 of 3 nodes, which is exactly what survives an election. A `w:1` write on an isolated primary could be rolled back; that is why only the non-critical inserts use `w:1`."),
    B("**Retries are safe.** If a timeout leaves the outcome unknown, the client retries; the unique `{sid, cid, semester}` index turns a duplicate into \"already registered\" instead of a second seat."),
    B("**Reads stay available (AP for reads).** Q2 and Q4 can be served from a reachable secondary and are marked as possibly stale, matching our report's \"last sync time\" approach. Shards on the majority side keep running normally."),
    P("Why: an overbooked class or a vanished registration is a real harm to a student, while a pause of a few seconds during registration is only an inconvenience."),
  ];
}

// ---------------- Part B: the distributed build ----------------
function partB(pre = "") {
  const H1 = H(pre);
  const cmp = readCsv("comparison.csv"), byOp = readCsv("comparison_by_op.csv");
  const probe = Object.fromEntries(readCsv("cluster_latency_probe.csv").map((r) => [r.test, r]));
  const repl = readCsv("replication_check.csv");
  const elections = fs.readFileSync(path.join(REPO, "results", "cluster_elections.csv"), "utf8")
    .split(/\r?\n/).filter((l) => /^s[MLF]\d,.*,PRIMARY$/.test(l));
  const op = (n, o) => byOp.find((r) => r.clients === String(n) && r.operation === o);
  const shardRow = (rs, name) => {
    const s = repl.find((r) => r.shard === rs && r.collection === "students");
    const e = repl.find((r) => r.shard === rs && r.collection === "enrollments");
    return [`${rs} (${name})`, f(s.count1, 0), f(e.count1, 0), `${f(100 * e.count1 / 240000, 0)}%`, `${f(e.count1, 0)} / ${f(e.count2, 0)} / ${f(e.count3, 0)}`];
  };
  const c1 = cmp.find((r) => r.clients === "1"), c16 = cmp.find((r) => r.clients === "16");
  return [
    H1("1. What we built"),
    P("`docker compose -f docker-compose.cluster.yml up -d` starts **11 mongo containers**: three shards, each a 3-member replica set (rsM = Main, rsL = Lahore, rsF = Faisalabad), a config server replica set and one `mongos`. A one-shot `init` service runs `cluster/init-cluster.sh`, which initiates the four replica sets, waits for primaries, adds the shards and tags each with its campus zone. `src/generate.py` is the Deliverable 1 generator: when it detects `mongos` it first applies `src/sharding.py` (primary shard rsM; students, enrollments and requests sharded on **{campus, sid}** with one zone range per campus, created while the collections are empty so every document is inserted straight onto its campus shard), then loads the **same 272,100 documents** (seed 42). The workload runs from the same image, unchanged; only `MONGO_URI` points at `mongos`. **Two deviations from the design:** (1) the config server replica set has **one member**, not three: with 13 processes the laptop's Docker VM swapped and the Docker engine crashed twice; (2) the unique registration index became **{campus, sid, cid, semester}**, because MongoDB requires a sharded unique index to start with the shard key. The rule is unchanged, since a student's campus never changes."),
    H1("2. Distribution, replication and routing"),
    table([2300, 1350, 1600, 1100, 3288], ["Shard (zone)", "Students", "Enrollments", "Share", "Enrollments on member 1 / 2 / 3"],
      [shardRow("rsM", "Main"), shardRow("rsL", "Lahore"), shardRow("rsF", "Faisalabad")], { right: [1, 2, 3, 4] }),
    caption("Table 1. getShardDistribution() (results/shard_distribution.txt) and direct counts on every member (results/replication_check.csv)."),
    P("**The distribution is deliberately uneven, 50 / 30 / 20 %.** Zone sharding pins each campus's key range to its own shard, so each shard holds exactly its campus's share of students; the balancer cannot even it out because it must respect the zones. That is the locality we designed for, at the cost of Main carrying half the data and load. Courses and both faculty fragments are unsharded and also sit on rsM. **Replication:** connecting directly to each member (bypassing `mongos`) gives identical counts for all six collections on all three members of **every** shard."),
    table([2700, 3400, 1300, 2238], ["Query (explain through mongos)", "Filter", "Stage", "Shards / docs examined"], [
      ["Q2 enrollments (65% of workload)", "{campus: \"L\", sid: 50011}", "SINGLE_SHARD", "rsL only; 8 keys, 8 docs"],
      ["Q4 course lookup; seat update", "{_id: \"L-PS218\"}", "SINGLE_SHARD", "rsM (unsharded)"],
      ["Q2 without campus", "{sid: 50011}", "SHARD_MERGE", "all 3; 240,000 docs (scan)"],
      ["Q3 course roster (design query)", "{cid, semester}", "SHARD_MERGE", "all 3; 75 docs via index"],
    ]),
    caption("Table 2. Routing (results/routing_explain.csv, raw plans in results/explain/)."),
    P("**The shard key serves our most frequent query:** Q2 carries the full key and touches one shard and 8 index entries. Every query in the timed workload is targeted; the scatter-gather cases are the roster query Q3 (300 a day, not in the timed mix) and any query that forgets `campus`: without it, all three shards scan their whole collection."),
    H1("3. Benchmark: baseline versus cluster"),
    table([1000, 2100, 2100, 2219, 2219], ["Clients", "Baseline ops/s", "Cluster ops/s", "Baseline avg / p95 ms", "Cluster avg / p95 ms"],
      cmp.map((r) => [r.clients, f(r.baseline_ops_s), f(r.cluster_ops_s), `${f(r.baseline_avg_ms)} / ${f(r.baseline_p95_ms)}`, `${f(r.cluster_avg_ms)} / ${f(r.cluster_p95_ms)}`]),
      { right: [0, 1, 2, 3, 4] }),
    caption(`Table 3. Same script, mix, clients, 10 s warm-up + 60 s, 3 interleaved repeats (results/comparison.csv). Cluster errors: ${c16.cluster_errors}, all in one 16-client run.`),
    img("results/baseline_vs_cluster_chart.png", 560, 214),
    caption("Figure 1. Throughput and latency, baseline (black) and cluster (grey)."),
    H1("4. Analysis: why the cluster is about 10 times slower here"),
    P(`The cluster reaches ${f(c1.cluster_ops_s)} ops/s with one client (baseline ${f(c1.baseline_ops_s)}) and peaks near 47 ops/s; every operation is slower, registration most (${f(op(16, "register").avg_ratio)}× at 16 clients, Q2 ${f(op(16, "read_enrollments").avg_ratio)}×). A single-client probe (results/cluster_latency_probe.csv) separates the causes:`),
    B(`**Router hop.** Q2 through mongos: median ${probe.q2_via_mongos.median_ms} ms; the same query sent straight to the shard primary: ${probe.q2_direct_shard.median_ms} ms. mongos adds a second network hop, routing-table lookups and its own CPU.`),
    B(`**Replication work.** An insert with w:1 takes ${probe.insert_w1.median_ms} ms; with w:"majority", j:true ${probe.insert_wmajority.median_ms} ms, because it waits for a secondary to fetch, apply and journal the write. Every write is now applied on three members instead of one.`),
    B(`**Two-phase commit.** Registration on one shard: ${probe.register_local.median_ms} ms; a Lahore student taking a Main course: ${probe.register_cross_shard.median_ms} ms (5.6×). Our design predicted 20% cross-shard registrations, but because courses are unsharded on rsM, **every Lahore and Faisalabad registration (50%) is cross-shard**. This is the main reason registration is ${f(op(1, "register").avg_ratio, 0)}× slower than the baseline.`),
    B("**Shared CPU.** All 11 mongo processes and the client share 2 physical cores. Idle, before any client connects, the cluster already uses about 1.5 of the 4 vCPUs (results/cluster_idle_cpu.csv: heartbeats, oplog tailing, routing refreshes); under load the client container got only about 24% CPU. Adding clients cannot add throughput: it only queues."),
    B(`**Unexpected: elections without any failure.** ${elections.length} times a new primary was elected during the runs (results/cluster_elections.csv). CPU-starved members missed heartbeats for more than the 10 s election timeout, so a secondary called an election; the priority-2 member then took the primary back, a second election. The 16-client run with ${c16.cluster_errors} errors and 11.7 ops/s overlaps one of these. A run without the CPU sampler gave the same 20 ops/s, so measurement overhead is not the cause.`),
    P("**On separate machines** each shard would have its own CPU, disk and cache: the idle overhead would not compete with the work, writes for the three campuses would run on three primaries in parallel, and spurious elections would stop. The router hop and majority acknowledgement would remain (about 1 network round trip each, under 1 ms on a LAN), so we would expect throughput to grow with shards while single-operation latency stays slightly above the single node. **Changes we take forward:** put courses in the campus zones (shard key {campus, _id}) so a home-campus registration is single-shard, and give all members equal priority so a starved primary is not fought over twice."),
  ];
}

// ---------------- Part C: break it and prove it ----------------
function partC(pre = "") {
  const H1 = H(pre);
  const t1 = readCsv("t1_results.csv"), t2 = readCsv("t2_results.csv"), t3 = readCsv("t3_results.csv"), t4 = readCsv("t4_results.csv");
  const inv = readCsv("invariants_after_tests.csv")[0], byOp = readCsv("comparison_by_op.csv");
  const L = t1.filter((r) => r.run.startsWith("t1_rsL")), M = t1.filter((r) => r.run.startsWith("t1_rsM"));
  const tgt = (rows) => rows.find((r) => r.target_shard === "True");
  const w1 = t2.find((r) => r.write_concern === "w:1"), wm = t2.find((r) => r.write_concern === "w:majority");
  const safe = t3.find((r) => r.mode === "safe"), unsafe = t3.find((r) => r.mode === "unsafe");
  const ph = (p) => t4.find((r) => r.phase === p);
  const q2p95 = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments").cluster_p95_ms;
  const regp95 = byOp.find((r) => r.clients === "16" && r.operation === "register").cluster_p95_ms;
  const otherMax = Math.max(...L.filter((r) => r.target_shard === "False").map((r) => +r.longest_pause_s));
  const t1row = (r) => [r.campus === "M" ? "Main" : r.campus === "L" ? "Lahore" : "Faisalabad",
    r.target_shard === "True" ? "**killed shard**" : "other shard", r.acked, r.acked_registrations, r.stored_of_acked, r.lost, r.errors, `${f(r.longest_pause_s)} s`];
  return [
    H1("1. What we tested"),
    P("We ran all tests on the Deliverable 2 cluster (three campus shards, each a 3-member replica set, one config server, one `mongos`, all in Docker on one laptop). The only change since Deliverable 2 is the fix we proposed there: all members now have **equal priority**, so a recovered node no longer forces a second election. Every test is a script in `tests/` or `src/`; raw per-operation logs are in `logs/` and summaries in `results/`. The critical operation is course registration: a conditional seat update and the enrollment insert in one transaction with `w:\"majority\", j:true`."),
    H1("2. T1: primary failure under load"),
    P("**Method.** `tests/t1_primary_failure.sh <shard>` finds the shard's current primary itself (`tests/find_primary.sh`), starts `src/t1_writer.py` through `mongos` with one thread per campus (continuous `w:\"majority\"` inserts; every fifth operation is a registration transaction), kills the primary with `docker compose kill` after 30 s, keeps writing for 60 s, restarts the node, and compares every acknowledged write in the client log with what is stored. The pause is the longest gap between two consecutive acknowledgements."),
    table([1300, 1500, 1000, 1150, 1000, 750, 850, 1088], ["Campus", "Shard", "Acked", "of which reg.", "Stored", "Lost", "Errors", "Longest pause"],
      [...L.map(t1row), ...M.map(t1row)], { right: [2, 3, 4, 5, 6, 7] }),
    caption("Table 1. Killing sL1 (primary of rsL, first three rows) and sM1 (primary of rsM, last three rows). results/t1_results.csv"),
    P(`**Result: no acknowledged write was lost** (${sum(t1, "acked")} acknowledged, all stored). When rsL's primary died, the Lahore thread's in-flight write blocked for ${f(tgt(L).longest_pause_s)} s while sL2 and sL3 elected sL3, then the driver's retryable write completed it, so the client saw **no error at all**; Main and Faisalabad never paused more than ${f(otherMax)} s. Killing rsM's primary paused **every** campus for about 21 s, because every registration takes its seat on the course document, and the courses collection lives on rsM. Three operations returned an error there, and two of those had in fact been committed: the client cannot tell "failed" from "succeeded but the answer was lost". Our safeguard is that every write carries a fixed _id, so a retry becomes a duplicate-key error instead of a second seat.`),
    H1("3. T2: network partition, w:1 versus w:\"majority\""),
    P("**Method.** To see the difference the client must still reach the isolated primary, as an application server on the same side of the partition would. `tests/t2_partition.sh` therefore runs the registration loop (`tests/t2_writer.js`) inside the rsM primary's container against localhost, waits 10 s, isolates that container with `docker network disconnect` for 35 s, reconnects it, waits until it has rejoined as a secondary, and counts which acknowledged registrations exist through `mongos`."),
    table([1500, 1500, 1500, 1500, 1300, 1338], ["Setting", "Acked before", "Acked during partition", "Survived", "Lost", "Errors"], [
      ["w:1", w1.acked_before_partition, w1.acked_during_partition, `${w1.survived_total} of ${w1.acked_total}`, `**${w1.acknowledged_lost}**`, w1.errors],
      ["w:\"majority\"", wm.acked_before_partition, wm.acked_during_partition, `${wm.survived_total} of ${wm.acked_total}`, `**${wm.acknowledged_lost}**`, wm.errors]], { right: [1, 2, 3, 4, 5] }),
    caption("Table 2. Partition of the rsM primary for 35 s while writing the critical operation (results/t2_results.csv)."),
    P(`**With w:1, ${w1.acknowledged_lost} students were told "registered" and then lost their seat.** The isolated primary kept accepting registrations for ${w1.last_ack_after_isolation_s} s until it noticed it had no majority and stepped down; meanwhile the other two members elected a new primary. When the old primary rejoined, it rolled back everything the majority had never seen (the ${w1.acked_during_partition} registrations from the partition plus ${Number(w1.acked_before_partition) - Number(w1.survived_before)} from just before it that had not replicated yet) into rollback files. **With w:"majority", 0 acknowledged registrations were lost:** during the partition no registration was acknowledged at all (the client got WriteConcernFailed or NotWritablePrimary and could retry), so nothing a student was promised could be rolled back. **Our design uses w:"majority" for registration**, as stated in Deliverable 1: a short "please retry" is acceptable, a vanished registration is not. The price is visible in the same table: in the 10 s before the partition the majority setting acknowledged ${wm.acked_before_partition} registrations against ${w1.acked_before_partition} for w:1. Non-critical request inserts keep w:1.`),
    H1("4. T3: correctness under concurrency, the last seat"),
    P(`**Method.** \`src/t3_last_seat.py\` sets a course to one free seat, starts ${safe.clients} client processes behind a barrier so they all try to register at the same moment, and repeats this for ${safe.rounds} courses. Rule: never oversold, and the seat counter equals the number of enrollments.`),
    table([3400, 1600, 1600, 1500, 1538], ["Mode", "Seats available", "Registrations granted", "Rounds oversold", "Counter wrong"], [
      ["With safeguard: one conditional atomic update {enrolled < capacity} + insert, transaction, w:\"majority\"", safe.rounds, safe.registrations_granted, safe.rounds_oversold, safe.rounds_counter_wrong],
      ["Without safeguard: read, check in the application, then write (w:1, no transaction)", unsafe.rounds, unsafe.registrations_granted, unsafe.rounds_oversold, unsafe.rounds_counter_wrong]], { right: [1, 2, 3, 4] }),
    caption("Table 3. 8 clients racing for 1 seat, 20 rounds each (results/t3_results.csv, per-round logs in logs/t3_*_rounds.csv)."),
    P(`**With the safeguard exactly one client wins every round** and the other seven are told "course full". The check and the increment happen in one atomic operation on the document, so a second client can never see the old count. **Without it, ${unsafe.registrations_granted} students got ${unsafe.rounds} seats: ${unsafe.extra_seats_sold} extra seats sold.** Worse, the counter still shows the course exactly full: every client read 99, wrote 100, and overwrote the others (a lost update), so the overbooking is invisible until students turn up. After all tests, **${inv.courses_checked} courses checked: ${inv.courses_over_capacity} over capacity and ${inv.courses_counter_mismatch} with a counter that disagrees with its enrollments** (\`src/check_invariants.py\`), including after the w:1 rollback, because the seat and the enrollment are rolled back together as one transaction.`),
    H1("5. T4: single points of failure"),
    table([2300, 3700, 3638], ["Component", "Why it is a single point of failure", "How production removes it"], [
      ["Config server (1 member)", "Holds the shard map. Tested: killed, every read and write through mongos failed (it could not target shard hosts), sharding a new collection timed out; recovery 6 s after restart.", "3-member config replica set (as designed), members on separate machines and racks."],
      ["mongos (one router)", "Every client goes through it. Tested: restarted while the config server was down, it could not start serving, a total outage.", "One mongos per application server (or several behind a load balancer); drivers list several mongos hosts."],
      ["Courses on rsM", "Not a single machine, but a single shard for every registration: T1 showed a rsM failover pauses all campuses (21 s).", "Shard courses by {campus, _id} into the campus zones so a home-campus registration needs only its own shard."],
      ["One laptop / Docker host", "All 11 processes share one CPU, disk and power supply; CPU starvation alone caused elections in Deliverable 2.", "Members of each replica set on separate hosts, ideally across campuses (2 + 1 per shard)."]]),
    caption(`Table 4. Tested components marked "Tested" (results/t4_results.csv, logs/t4_spof_*.log). Healthy phase: ${ph("healthy").reads_ok} reads and ${ph("healthy").writes_ok} writes, 0 failed.`),
    H1("6. Scorecard against the Deliverable 1 targets"),
    table([2000, 2200, 3400, 2038], ["Target (Deliverable 1)", "Result", "Evidence", "Status"], [
      ["T1 No acknowledged registration lost when one node is killed", `0 of ${sum(t1, "acked_registrations")} registrations (0 of ${sum(t1, "acked")} writes) lost`, "T1 on rsL and rsM; T2: 0 lost with w:\"majority\" (332 lost with w:1)", "**Met.** Load was 3 writer threads, not 16 clients"],
      ["T2 Write pause ≤ 15 s after a primary fails", `${f(tgt(L).longest_pause_s)} s (rsL), ${f(tgt(M).longest_pause_s)} s (rsM)`, "Longest gap between acknowledgements, t1_results.csv", "**Not met.** Election (10 s timeout) plus a CPU-starved laptop"],
      ["T3 Other campuses see 0 errors during a failover", `rsL kill: 0 errors, ≤ ${f(otherMax)} s pause. rsM kill: all campuses paused ~21 s`, "Per-campus rows in Table 1", "**Partly met.** Fails when Main fails, because courses live there"],
      ["T4 No overbooking: enrolled ≤ capacity, counter = enrollments", `0 oversold in ${safe.rounds} races; ${inv.courses_checked} courses consistent after all tests`, "t3_results.csv, invariants_after_tests.csv", "**Met**"],
      ["T5 Q2 p95 ≤ 70 ms and registration p95 ≤ 875 ms at 16 clients", `Q2 p95 ${f(q2p95, 0)} ms; registration p95 ${f(regp95, 0)} ms`, "Deliverable 2 benchmark, comparison_by_op.csv", "**Not met.** 11 processes on 2 cores; 50% of registrations cross-shard"]]),
    caption("Table 5. Scorecard."),
    H1("7. Recommendations and lessons"),
    B("**Keep w:\"majority\" for anything a user is told is done.** T2 is the clearest result of the project: the same code with w:1 lost 332 confirmed registrations in one 35-second partition; with majority it lost none."),
    B("**Put the seat check and the increment in one conditional atomic update.** Read-check-write sold 100 extra seats and hid them behind a correct-looking counter; one update with the condition in its filter sold none."),
    B("**Make every write safe to retry.** A failover produced writes that committed but reported an error. Fixed _ids and the unique {campus, sid, cid, semester} index turn a retry into a harmless duplicate."),
    B("**Shard by the access pattern of the critical operation, not only of the most frequent query.** Our key serves Q2 well, but leaving courses on Main made half of all registrations cross-shard (Deliverable 2) and made Main's failover everyone's failover (T1). Next step: courses sharded by {campus, _id} in the campus zones."),
    B("**Remove the remaining single points of failure before production:** a 3-member config replica set, one mongos per application server, and replica-set members on separate machines. On one laptop, CPU starvation alone caused elections and missed the 15 s pause target."),
    P("**Main lessons.** Durability and correctness were decided by two settings we chose in Deliverable 1 (majority writes, conditional update), and both held under every failure we caused. Availability and performance were decided by placement (where the courses live, how many machines), and that is where we fell short. Measuring each cost on its own, rather than guessing, is what let us explain every surprise."),
  ];
}

// ---------------- document ----------------
function makeDoc(title, children) {
  const pb = { style: BorderStyle.SINGLE, size: 4, color: BLACK, space: 24 };
  return new Document({
    creator: "Riphah ADB team", title,
    styles: {
      default: { document: { run: { font: FONT, size: 24, color: BLACK } } },
      characterStyles: [{ id: "Hyperlink", name: "Hyperlink", basedOn: "DefaultParagraphFont", run: { color: BLACK, underline: { type: "single", color: BLACK } } }],
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 140, after: 60 }, keepNext: true, outlineLevel: 1 } },
        { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { font: FONT, size: 32, bold: true, color: BLACK }, paragraph: { spacing: { before: 0, after: 160 }, keepNext: true, outlineLevel: 0 } },
      ],
    },
    numbering: { config: [{ reference: "b", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 360, hanging: 220 } } } }] }] },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 },
        borders: { pageBorders: { offsetFrom: "page" }, pageBorderTop: pb, pageBorderBottom: pb, pageBorderLeft: pb, pageBorderRight: pb } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 24, color: BLACK })] })] }) },
      children,
    }],
  });
}
const outputs = [
  ["Part A Report", "Part A Report: Design and Baseline", [...partA()]],
  ["Part B Report", "Part B Report: The Distributed Build", [...partB()]],
  ["Part C Report", "Part C Report: Break It & Prove It", [...partC()]],
  ["Final Report", "Final Report: Design, Build, and Break a Distributed Database", [
    partTitle("Part A: Design and Baseline"), ...partA("A"),
    new Paragraph({ children: [new PageBreak()] }), partTitle("Part B: The Distributed Build"), ...partB("B"),
    new Paragraph({ children: [new PageBreak()] }), partTitle("Part C: Break It & Prove It"), ...partC("C")]],
];
(async () => {
  for (const [file, subtitle, body] of outputs) {
    const out = path.join(REPO, "docs", `${file}.docx`);
    fs.writeFileSync(out, await Packer.toBuffer(makeDoc(subtitle, [...cover(subtitle), ...body])));
    console.log("Wrote", out);
  }
})();
