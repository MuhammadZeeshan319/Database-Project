// Builds docs/Slides_Deliverable2.pptx (8 slides) from the results CSVs.
//   PPTX_SKILL=<pptx skill dir> node docs/build/build_slides_d2.js <repo>
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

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
const nElections = fs.readFileSync(path.join(REPO, "results", "cluster_elections.csv"), "utf8")
  .split(/\r?\n/).filter((l) => /^s[MLF]\d,.*,PRIMARY$/.test(l)).length;

const THEME = {
  name: "Riphah Navy Gold", headFontFace: "Cambria", bodyFontFace: "Calibri",
  colors: { dk1: "1B2333", lt1: "FFFFFF", dk2: "1E2F5A", lt2: "EEF2F8",
    accent1: "1E2F5A", accent2: "D9A43A", accent3: "4F7CC0", accent4: "3A9A5B", accent5: "B4462E", accent6: "8A8F98",
    hlink: "2A5599", folHlink: "6D4C9A" },
};
const HEX = THEME.colors;
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Riphah Distributed Database - Deliverable 2";
const C = pres.SchemeColor;

pres.defineSlideMaster({
  title: "TITLE_DARK", background: { color: C.text2 },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.6, y: 1.25, w: 8.8, h: 1.3, fontSize: 36, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } }],
});
pres.defineSlideMaster({
  title: "CONTENT", background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9, h: 0.65, fontSize: 26, bold: true, color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "Riphah ADB Project · Deliverable 2", options: { x: 0.5, y: 5.25, w: 5, h: 0.25, fontSize: 9, color: C.accent6, margin: 0 } } },
  ],
  slideNumber: { x: 9.0, y: 5.25, w: 0.5, h: 0.25, fontSize: 9, color: C.accent6, align: "right" },
});

const T = (slide, text, o) => slide.addText(text, { isTextBox: true, fontSize: 14, color: C.text1, valign: "top", margin: 0, ...o });
const card = (slide, x, y, w, h, fill) => slide.addShape(pres.shapes.ROUNDED_RECTANGLE,
  { x, y, w, h, rectRadius: 0.08, fill: { color: fill || C.background2 }, line: { color: fill || C.background2 } });
const bullets = (items, o = {}) => items.map((t, i) => ({
  text: t, options: { bullet: { indent: 14 }, paraSpaceAfter: 5, breakLine: i < items.length - 1, ...o } }));
const num = (v, d = 0) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const hdr = (cols) => cols.map((h) => ({ text: h, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 } } }));
const tblOpts = { fontSize: 12, fontFace: "Calibri", color: HEX.dk1, border: { type: "solid", pt: 0.75, color: "B7C3D6" }, rowH: 0.3 };
const c1 = cmp.find((r) => r.clients === "1");
const op = (n, o) => byOp.find((r) => r.clients === String(n) && r.operation === o);

// 1. Title
let s = pres.addSlide({ masterName: "TITLE_DARK" });
s.addText("We built the cluster. On one laptop it is 10× slower, and here is why", { placeholder: "title" });
T(s, "Deliverable 2: The Distributed Build  ·  Muhammad Zeeshan · Farhan Ahmed · Subhan Ahmed", { x: 0.6, y: 2.65, w: 8.8, h: 0.35, fontSize: 14, color: C.accent2 });
[["3 × 3", "shards × replica-set members\n(Main · Lahore · Faisalabad)"], ["272,100", "same documents as the baseline\n(seed 42)"], ["0", "workload code changed:\nonly MONGO_URI → mongos"]].forEach(([n, l], i) => {
  const x = 0.6 + i * 3.0;
  T(s, n, { x, y: 3.35, w: 2.7, h: 0.6, fontSize: 32, bold: true, color: C.background1, fontFace: "Cambria" });
  T(s, l, { x, y: 3.95, w: 2.7, h: 0.7, fontSize: 12, color: "CADCFC" });
});
T(s, "github.com/MuhammadZeeshan319/Database-Project", { x: 0.6, y: 0.45, w: 8.8, h: 0.3, fontSize: 12, color: "CADCFC" });
s.addNotes("Plan for 8 minutes: build (1 min), live demo (3 min max), results and explanation (4 min).");

// 2. What we built + demo commands
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("What we built: three campus zones on replica sets", { placeholder: "title" });
s.addImage({ path: path.join(REPO, "docs/cluster_diagram.png"), x: 0.4, y: 1.05, w: 5.4, h: 3.04, altText: "Cluster: mongos, one config server, three shards each with a primary and two secondaries" });
T(s, [{ text: "Reproducible from a clean clone", options: { bold: true, color: C.accent1, breakLine: true } },
  ...bullets(["docker compose -f docker-compose.cluster.yml up -d", "init service: 4 replica sets, add shards, zones", "generate.py shards the empty collections, then loads", "Shard key {campus, sid} + one zone per campus"], { fontSize: 12 })],
{ x: 6.05, y: 1.1, w: 3.5, h: 2.3, fontSize: 13 });
card(s, 6.05, 3.4, 3.45, 1.15, "F7EBD3");
T(s, [{ text: "Deviation from the design", options: { bold: true, breakLine: true } },
  { text: "1 config server instead of 3: with 13 processes Docker swapped and crashed twice. A known single point of failure (Deliverable 3, T4)." }],
{ x: 6.2, y: 3.47, w: 3.2, h: 1.05, fontSize: 11 });
T(s, "Unique index is {campus, sid, cid, semester}: a sharded unique index must start with the shard key.", { x: 0.5, y: 4.35, w: 5.4, h: 0.5, fontSize: 11, italic: true, color: C.accent6 });
s.addNotes("LIVE DEMO part 1: docker compose -f docker-compose.cluster.yml ps  (11 containers healthy). Then: docker compose -f docker-compose.cluster.yml exec mongos mongosh --quiet --eval \"sh.status()\"");

// 3. Distribution
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Distribution: 50 / 30 / 20, uneven on purpose", { placeholder: "title" });
const enr = ["rsM", "rsL", "rsF"].map((rs) => Number(repl.find((r) => r.shard === rs && r.collection === "enrollments").count1));
s.addChart(pres.charts.BAR, [{ name: "Enrollments", labels: ["rsM (Main)", "rsL (Lahore)", "rsF (Faisalabad)"], values: enr }], {
  x: 0.4, y: 1.1, w: 4.8, h: 3.3, barDir: "col", chartColors: [HEX.accent1, HEX.accent3, HEX.accent2], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: "#,##0", dataLabelFontSize: 12, dataLabelColor: HEX.dk1, showTitle: true, title: "enrollments.getShardDistribution(): documents per shard",
  titleFontSize: 12, titleColor: HEX.dk1, catAxisLabelFontSize: 12, catAxisLabelColor: HEX.dk1, valAxisHidden: true,
  valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false, titleFontFace: "+mn-lt", catAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
});
card(s, 5.5, 1.15, 4.0, 3.3);
T(s, bullets([
  "Zones pin each campus's key range to its own shard",
  "So each shard holds exactly its campus's share: 15k / 9k / 6k students",
  "The balancer cannot even it out: it must respect zones",
  "Price of locality: Main carries 50% of data and load, plus the unsharded courses and faculty",
  "Fix if Main overloads: add a 2nd shard to zone MAIN",
]), { x: 5.7, y: 1.3, w: 3.65, h: 3.1, fontSize: 13 });
s.addNotes("LIVE DEMO part 2: docker compose -f docker-compose.cluster.yml exec mongos mongosh --quiet /cluster/show-distribution.js");

// 4. Replication
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Replication: every member holds the same data", { placeholder: "title" });
const rrows = [hdr(["Shard", "Collection", "Member 1", "Member 2", "Member 3", "Match"])];
for (const rs of ["rsM", "rsL", "rsF"]) for (const coll of ["students", "enrollments"]) {
  const r = repl.find((x) => x.shard === rs && x.collection === coll);
  rrows.push([rs, coll, num(r.count1), num(r.count2), num(r.count3), r.match === "True" ? "yes" : "NO"]);
}
s.addTable(rrows, { ...tblOpts, x: 0.5, y: 1.15, w: 6.0, colW: [0.8, 1.3, 1.05, 1.05, 1.05, 0.75], align: "right" });
card(s, 6.8, 1.15, 2.7, 2.45);
T(s, bullets(["Counted directly on each mongod (directConnection), not through mongos", "All 6 collections match on all 9 shard members", "Script: src/verify_replication.py"]),
  { x: 6.95, y: 1.3, w: 2.45, h: 2.3, fontSize: 12 });
T(s, "Members by role at check time: sM1 / sL1 / sF1 primary, the others secondary. Output: results/replication_check.csv", { x: 0.5, y: 3.9, w: 9, h: 0.4, fontSize: 11, italic: true, color: C.accent6 });

// 5. Routing
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Routing: our main query goes to one shard", { placeholder: "title" });
s.addTable([hdr(["Query", "Filter", "mongos stage", "Shards"]),
  ["Q2 enrollments (65%)", "{campus, sid}", { text: "SINGLE_SHARD", options: { bold: true, color: HEX.accent4 } }, "1 (rsL), 8 docs"],
  ["Q4 catalog, seat update", "{_id}", { text: "SINGLE_SHARD", options: { bold: true, color: HEX.accent4 } }, "1 (rsM)"],
  ["Q2 without campus", "{sid}", { text: "SHARD_MERGE", options: { bold: true, color: HEX.accent5 } }, "3, scans 240,000"],
  ["Q3 course roster", "{cid, semester}", { text: "SHARD_MERGE", options: { bold: true, color: HEX.accent5 } }, "3, 75 docs"]],
{ ...tblOpts, x: 0.5, y: 1.15, w: 9.0, colW: [2.6, 2.0, 2.2, 2.2] });
T(s, bullets([
  "Yes, the shard key serves our most frequent query: Q2 carries {campus, sid}",
  "Every query in the timed workload is targeted; scatter-gather only for the roster (300/day) or a query that drops campus",
  "But the critical registration touches rsM (courses) + the student's shard → 2-phase commit for Lahore and Faisalabad students",
]), { x: 0.5, y: 2.85, w: 9, h: 1.8, fontSize: 13 });
s.addNotes("LIVE DEMO part 3: docker compose -f docker-compose.cluster.yml run --rm tools python src/explain_routing.py  (shows SINGLE_SHARD then SHARD_MERGE)");

// 6. Benchmark comparison
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Same benchmark: the cluster is about 10× slower", { placeholder: "title" });
const labels = cmp.map((r) => `${r.clients}`);
s.addChart(pres.charts.BAR, [
  { name: "Baseline (1 node)", labels, values: cmp.map((r) => Number(r.baseline_ops_s)) },
  { name: "Cluster", labels, values: cmp.map((r) => Number(r.cluster_ops_s)) }], {
  x: 0.4, y: 1.05, w: 4.7, h: 3.5, barDir: "col", chartColors: [HEX.accent1, HEX.accent2], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: "#,##0", dataLabelFontSize: 10, dataLabelColor: HEX.dk1, showTitle: true, title: "Throughput (ops/s) by concurrent clients",
  titleFontSize: 12, titleColor: HEX.dk1, catAxisLabelFontSize: 11, catAxisLabelColor: HEX.dk1, valAxisHidden: true,
  valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: true, legendPos: "b", legendFontSize: 10,
  titleFontFace: "+mn-lt", catAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt",
});
s.addTable([hdr(["Clients", "Base p95", "Cluster p95"]),
  ...cmp.map((r) => [r.clients, num(r.baseline_p95_ms), num(r.cluster_p95_ms)])],
{ ...tblOpts, x: 5.4, y: 1.15, w: 4.1, colW: [1.1, 1.5, 1.5], align: "right" });
T(s, [{ text: "Latency in ms. ", options: { bold: true } }, { text: `Same script, mix, 10 s warm-up + 60 s, 3 repeats. Cluster errors: ${cmp.find((r) => r.clients === "16").cluster_errors}, all in one 16-client run.` }],
  { x: 5.4, y: 2.85, w: 4.1, h: 0.9, fontSize: 12 });
T(s, `Registration ${num(op(16, "register").avg_ratio, 0)}× slower, Q2 ${num(op(16, "read_enrollments").avg_ratio, 0)}× slower at 16 clients`, { x: 5.4, y: 3.8, w: 4.1, h: 0.7, fontSize: 14, bold: true, color: C.accent1 });

// 7. Why
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Why: four costs, measured one at a time", { placeholder: "title" });
const why = [
  ["Router hop", `${probe.q2_via_mongos.median_ms} ms`, `vs ${probe.q2_direct_shard.median_ms} ms straight to the shard (Q2 median)`],
  ["Replication", `${probe.insert_wmajority.median_ms} ms`, `w:"majority" insert vs ${probe.insert_w1.median_ms} ms with w:1`],
  ["2-phase commit", `${probe.register_cross_shard.median_ms} ms`, `cross-shard registration vs ${probe.register_local.median_ms} ms on one shard. 50% of registrations, not the 20% we predicted`],
  ["Shared CPU", "~1.5 vCPU", "used by the idle cluster: 11 mongo processes on 2 physical cores; the client got ~24% CPU"],
];
why.forEach(([h, big, txt], i) => {
  const y = 1.1 + i * 0.85;
  card(s, 0.5, y, 9.0, 0.75);
  T(s, h, { x: 0.7, y: y + 0.1, w: 1.9, h: 0.55, fontSize: 15, bold: true, color: C.accent1, fontFace: "Cambria", valign: "middle" });
  T(s, big, { x: 2.6, y: y + 0.1, w: 1.6, h: 0.55, fontSize: 20, bold: true, color: C.accent2, fontFace: "Cambria", valign: "middle" });
  T(s, txt, { x: 4.3, y: y + 0.1, w: 5.1, h: 0.55, fontSize: 12, valign: "middle" });
});
T(s, `Surprise: ${nElections} elections with nothing killed. CPU-starved members missed heartbeats > 10 s; the priority-2 member then took the primary back (2nd election).`,
  { x: 0.5, y: 4.55, w: 9, h: 0.55, fontSize: 12, bold: true, color: HEX.accent5 });
s.addNotes("Single-client probe: src/probe_latency.py, results/cluster_latency_probe.csv. Elections: results/cluster_elections.csv. A rerun without the docker stats sampler gave the same 20 ops/s, so measurement overhead is not the cause.");

// 8. On separate machines
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("On separate machines, and what we change", { placeholder: "title" });
card(s, 0.5, 1.15, 4.35, 3.4);
T(s, "What would change", { x: 0.7, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true, color: C.accent1, fontFace: "Cambria" });
T(s, bullets([
  "Each shard gets its own CPU, disk and cache: idle overhead stops competing with work",
  "Three primaries take writes in parallel, so throughput grows with shards",
  "No CPU starvation, no spurious elections",
  "Router hop and majority ack stay: ~1 LAN round trip each (< 1 ms)",
]), { x: 0.7, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });
card(s, 5.15, 1.15, 4.35, 3.4, "E6F3EA");
T(s, "What we change next", { x: 5.35, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true, color: C.accent1, fontFace: "Cambria" });
T(s, bullets([
  "Put courses in the campus zones ({campus, _id}): home-campus registration becomes single-shard",
  "Equal member priorities: no second election after a failover",
  "Keep w:\"majority\" for registration: correctness is the target, not speed on one laptop",
  "Deliverable 3: kill primaries, partition members, race for the last seat",
]), { x: 5.35, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });

const out = path.join(REPO, "docs", "Slides_Deliverable2.pptx");
pres.writeFile({ fileName: out }).then(async () => { await applyTheme(out, THEME); console.log("Wrote", out); });
