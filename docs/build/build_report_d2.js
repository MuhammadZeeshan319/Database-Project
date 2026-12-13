// Builds docs/Build_Report_Deliverable2.docx from the results CSVs.
//   node docs/build/build_report_d2.js <repo>      (needs the `docx` npm package)
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, AlignmentType,
  HeadingLevel, WidthType, ShadingType, BorderStyle, LevelFormat, Footer, PageNumber,
} = require("docx");

const REPO = process.argv[2];
const readCsv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(REPO, "results", f), "utf8").trim().split(/\r?\n/);
  const k = h.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").map((v, i) => [k[i], v])));
};
const cmp = readCsv("comparison.csv");
const byOp = readCsv("comparison_by_op.csv");
const probe = Object.fromEntries(readCsv("cluster_latency_probe.csv").map((r) => [r.test, r]));
const repl = readCsv("replication_check.csv");
const elections = fs.readFileSync(path.join(REPO, "results", "cluster_elections.csv"), "utf8")
  .split(/\r?\n/).filter((l) => /^s[MLF]\d,.*,PRIMARY$/.test(l));

const FONT = "Times New Roman";
const BLACK = "000000";
const border = { style: BorderStyle.SINGLE, size: 4, color: BLACK };
const borders = { top: border, bottom: border, left: border, right: border };
const run = (t, o = {}) => new TextRun({ text: t, font: FONT, size: 24, color: BLACK, ...o });
const rich = (s, o = {}) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((p) =>
  p.startsWith("**") ? run(p.slice(2, -2), { ...o, bold: true })
    : p.startsWith("`") ? run(p.slice(1, -1), o) : run(p, o));
const P = (s, o = {}) => new Paragraph({ children: rich(s), alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 240 }, ...o });
const B = (s) => new Paragraph({ children: rich(s), alignment: AlignmentType.JUSTIFIED, numbering: { reference: "b", level: 0 }, spacing: { after: 30, line: 240 } });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const caption = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [run(t, { italics: true, size: 22 })] });

function table(widths, header, rows, opts = {}) {
  const cell = (txt, i, head) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA },
    shading: head ? { fill: "D9D9D9", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 20, bottom: 20, left: 70, right: 70 },
    children: [new Paragraph({
      alignment: (opts.right || []).includes(i) && !head ? AlignmentType.RIGHT : AlignmentType.LEFT,
      children: rich(String(txt), { bold: head || undefined, size: opts.size || 24 }),
    })],
  });
  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: header.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false)) }))],
  });
}
const img = (file, w, h) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 20 },
  children: [new ImageRun({ type: "png", data: fs.readFileSync(path.join(REPO, file)), transformation: { width: w, height: h } })] });
const f = (v, d = 1) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const op = (n, o) => byOp.find((r) => r.clients === String(n) && r.operation === o);

const C18 = (t, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: o.after ?? 120 },
  children: [run(t, { size: 36, bold: o.bold })] });
const cover = [
  new Paragraph({ spacing: { before: 2400 }, children: [] }),
  C18("Riphah International University", { bold: true, after: 240 }),
  C18("Advanced Database Systems Project", { after: 600 }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [run("Riphah Distributed Database", { size: 40, bold: true })] }),
  C18("Deliverable 2: The Distributed Build", { after: 120 }),
  C18("Build Report · Week 15", { after: 900 }),
  C18("Group Members", { bold: true, after: 200 }),
  C18("Muhammad Zeeshan (56038)"), C18("Farhan Ahmed (56193)"), C18("Subhan Ahmed (55572)", { after: 900 }),
  C18("Repository", { bold: true, after: 120 }),
  C18("https://github.com/MuhammadZeeshan319/Database-Project"),
];

const shardRow = (rs, name) => {
  const s = repl.find((r) => r.shard === rs && r.collection === "students");
  const e = repl.find((r) => r.shard === rs && r.collection === "enrollments");
  return [`${rs} (${name})`, f(s.count1, 0), f(e.count1, 0), `${f(100 * e.count1 / 240000, 0)}%`,
    `${f(e.count1, 0)} / ${f(e.count2, 0)} / ${f(e.count3, 0)}`];
};
const c1 = cmp.find((r) => r.clients === "1"), c16 = cmp.find((r) => r.clients === "16");

const body = [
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
  caption("Figure 1. Throughput and latency, baseline (blue) and cluster (orange)."),

  H1("4. Analysis: why the cluster is about 10 times slower here"),
  P(`The cluster reaches ${f(c1.cluster_ops_s)} ops/s with one client (baseline ${f(c1.baseline_ops_s)}) and peaks near 47 ops/s; every operation is slower, registration most (${f(op(16, "register").avg_ratio)}× at 16 clients, Q2 ${f(op(16, "read_enrollments").avg_ratio)}×). A single-client probe (results/cluster_latency_probe.csv) separates the causes:`),
  B(`**Router hop.** Q2 through mongos: median ${probe.q2_via_mongos.median_ms} ms; the same query sent straight to the shard primary: ${probe.q2_direct_shard.median_ms} ms. mongos adds a second network hop, routing-table lookups and its own CPU.`),
  B(`**Replication work.** An insert with w:1 takes ${probe.insert_w1.median_ms} ms; with w:"majority", j:true ${probe.insert_wmajority.median_ms} ms, because it waits for a secondary to fetch, apply and journal the write. Every write is now applied on three members instead of one.`),
  B(`**Two-phase commit.** Registration on one shard: ${probe.register_local.median_ms} ms; a Lahore student taking a Main course: ${probe.register_cross_shard.median_ms} ms (5.6×). Our design predicted 20% cross-shard registrations, but because courses are unsharded on rsM, **every Lahore and Faisalabad registration (50%) is cross-shard**. This is the main reason registration is ${f(op(1, "register").avg_ratio, 0)}× slower than the baseline.`),
  B("**Shared CPU.** All 11 mongo processes and the client share 2 physical cores. Idle, before any client connects, the cluster already uses about 1.5 of the 4 vCPUs (results/cluster_idle_cpu.csv: heartbeats, oplog tailing, routing refreshes); under load the client container got only about 24% CPU. Adding clients cannot add throughput: it only queues."),
  B(`**Unexpected: elections without any failure.** ${elections.length} times a new primary was elected during the runs (results/cluster_elections.csv). CPU-starved members missed heartbeats for more than the 10 s election timeout, so a secondary called an election; the priority-2 member then took the primary back, a second election. The 16-client run with ${c16.cluster_errors} errors and 11.7 ops/s overlaps one of these. A run without the CPU sampler gave the same 20 ops/s, so measurement overhead is not the cause.`),
  P("**On separate machines** each shard would have its own CPU, disk and cache: the idle overhead would not compete with the work, writes for the three campuses would run on three primaries in parallel, and spurious elections would stop. The router hop and majority acknowledgement would remain (about 1 network round trip each, under 1 ms on a LAN), so we would expect throughput to grow with shards while single-operation latency stays slightly above the single node. **Changes we take forward:** put courses in the campus zones (shard key {campus, _id}) so a home-campus registration is single-shard, and give all members equal priority so a starved primary is not fought over twice."),
];

const doc = new Document({
  creator: "Riphah ADB team", title: "Deliverable 2: Build Report",
  styles: {
    default: { document: { run: { font: FONT, size: 24, color: BLACK } } },
    paragraphStyles: [{ id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
      run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 120, after: 60 }, keepNext: true, outlineLevel: 0 } }],
  },
  numbering: { config: [{ reference: "b", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 360, hanging: 220 } } } }] }] },
  sections: [
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: cover },
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 }, pageNumbers: { start: 1 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
        children: [run("Riphah ADB Project · Deliverable 2 · page ", { size: 20 }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20, color: BLACK })] })] }) },
      children: body },
  ],
});
Packer.toBuffer(doc).then((b) => {
  const out = process.env.OUT || path.join(REPO, "docs", "Build_Report_Deliverable2.docx");
  fs.writeFileSync(out, b);
  console.log("Wrote", out);
});
