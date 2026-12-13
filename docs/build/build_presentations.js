// Builds all decks in one style (Times New Roman; navy, blue, orange and green):
//   docs/Part A Presentation.pptx (6), Part B Presentation.pptx (8), Part C Presentation.pptx (8),
//   docs/Final Presentation.pptx (all of them behind one title slide)
//   PPTX_SKILL=<pptx skill dir> node docs/build/build_presentations.js <repo>
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const REPO = process.argv[2];
const NOTES = JSON.parse(fs.readFileSync(path.join(__dirname, "doc_notes_d1.json"), "utf8"));
const readCsv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(REPO, "results", f), "utf8").trim().split(/\r?\n/);
  const k = h.split(",");
  return rows.map((r) => Object.fromEntries(r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, k.length)
    .map((v, i) => [k[i], v.replace(/,$/, "").replace(/^"|"$/g, "")])));
};
const FONT = "Times New Roman";
// Colour palette (same as the original diagrams): navy, blue, orange, green
const NAVY = "1F3A68", BLUE = "2A5599", ORANGE = "D9822B", GREEN = "3A9A5B", RED = "C0392B", INK = "1D2430", MUTED = "5B6472", LIGHT = "EEF3FA", RULE = "C9D3E3";
const K = INK, HEAD = NAVY;
const THEME = { name: "Riphah Blue", headFontFace: FONT, bodyFontFace: FONT,
  colors: { dk1: INK, lt1: "FFFFFF", dk2: NAVY, lt2: LIGHT, accent1: BLUE, accent2: ORANGE, accent3: GREEN, accent4: "7F9CC9", accent5: RED, accent6: "8A8F98", hlink: BLUE, folHlink: NAVY } };
const num = (v, d = 0) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k]), 0);

function newDeck(title) {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9";
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pres.title = title;
  pres.defineSlideMaster({ title: "TITLE", background: { color: NAVY },
    objects: [{ rect: { x: 0, y: 0, w: 0.25, h: 5.625, fill: { color: ORANGE } } },
      { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.7, w: 8.8, h: 1.8, fontSize: 32, bold: true, color: "FFFFFF", fontFace: FONT, valign: "bottom", align: "left", margin: 0 }, text: "" } },
      { line: { x: 0.6, y: 2.62, w: 2.5, h: 0, line: { color: ORANGE, width: 3 } } }] });
  pres.defineSlideMaster({ title: "CONTENT", background: { color: "FFFFFF" },
    objects: [{ rect: { x: 0, y: 0, w: 10, h: 0.12, fill: { color: NAVY } } },
      { rect: { x: 0.5, y: 0.38, w: 0.08, h: 0.5, fill: { color: ORANGE } } },
      { placeholder: { options: { name: "title", type: "title", x: 0.7, y: 0.3, w: 8.8, h: 0.65, fontSize: 26, bold: true, color: NAVY, fontFace: FONT, valign: "middle", align: "left", margin: 0 }, text: "" } },
      { line: { x: 0.5, y: 5.18, w: 9, h: 0, line: { color: RULE, width: 0.75 } } }],
    slideNumber: { x: 9.0, y: 5.25, w: 0.5, h: 0.25, fontSize: 9, color: MUTED, fontFace: FONT, align: "right" } });
  return pres;
}
function kit(pres, label) {
  const T = (s, text, o = {}) => s.addText(text, { isTextBox: true, fontSize: 14, color: o.bold && (o.fontSize || 14) >= 15 ? NAVY : INK, fontFace: FONT, valign: "top", margin: 0, ...o });
  const card = (s, x, y, w, h, fill, accent) => {
    s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: fill || LIGHT }, line: { color: fill === "FFFFFF" ? RULE : fill || LIGHT, width: 0.75 } });
    s.addShape(pres.shapes.RECTANGLE, { x, y, w: 0.07, h, fill: { color: accent || BLUE }, line: { color: accent || BLUE, width: 0 } });
  };
  const bullets = (items, o = {}) => items.map((t, i) => ({ text: t, options: { bullet: { indent: 14 }, paraSpaceAfter: 5, breakLine: i < items.length - 1, ...o } }));
  const hdr = (cols) => cols.map((h) => ({ text: h, options: { bold: true, color: "FFFFFF", fill: { color: HEAD } } }));
  const tbl = { fontSize: 12, fontFace: FONT, color: INK, border: { type: "solid", pt: 0.75, color: RULE }, rowH: 0.3 };
  const chart = { chartColors: [BLUE, ORANGE, GREEN], dataLabelColor: INK, catAxisLabelColor: INK, titleColor: NAVY, valAxisHidden: true, catAxisLineColor: RULE,
    valGridLine: { style: "none" }, catGridLine: { style: "none" }, titleFontFace: FONT, catAxisLabelFontFace: FONT, dataLabelFontFace: FONT, legendFontFace: FONT, legendColor: INK };
  const slide = (title) => {
    const s = pres.addSlide({ masterName: "CONTENT" });
    s.addText(title, { placeholder: "title" });
    T(s, `Riphah Distributed Database · ${label}`, { x: 0.5, y: 5.25, w: 5, h: 0.25, fontSize: 9, color: MUTED });
    return s;
  };
  const titleSlide = (title, sub, stats) => {
    const s = pres.addSlide({ masterName: "TITLE" });
    s.addText(title, { placeholder: "title" });
    T(s, "Advanced Database Systems · Riphah International University", { x: 0.6, y: 0.35, w: 8.8, h: 0.3, fontSize: 12, color: "C9D3E3" });
    T(s, sub, { x: 0.6, y: 2.8, w: 8.8, h: 0.35, fontSize: 16, italic: true, color: "FFFFFF" });
    T(s, "Muhammad Zeeshan (56038) · Farhan Ahmed (56193) · Subhan Ahmed (55572)", { x: 0.6, y: 3.15, w: 8.8, h: 0.3, fontSize: 13, color: "C9D3E3" });
    (stats || []).forEach(([n, l], i) => {
      const x = 0.6 + i * 3.0;
      T(s, String(n), { x, y: 3.65, w: 2.8, h: 0.6, fontSize: 30, bold: true, color: ORANGE });
      T(s, l, { x, y: 4.25, w: 2.8, h: 0.75, fontSize: 12, color: "FFFFFF" });
    });
    return s;
  };
  return { T, card, bullets, hdr, tbl, chart, slide, titleSlide };
}

// ---------------- Part A (6 slides) ----------------
function partA(pres, label) {
  const { T, card, bullets, hdr, tbl, chart, slide, titleSlide } = kit(pres, label);
  const summary = readCsv("baseline.csv"), byOp = readCsv("baseline_by_op.csv");
  let s = titleSlide("Part A: one overloaded server, three campuses", "Part A: Design and Baseline",
    [["30,000", "students\nMain 15k · Lahore 9k · Fsd 6k"], ["240,000", "enrollment records"], ["272,100", "documents generated\n(seed 42, reproducible)"]]);
  T(s, "Critical operation: course registration. Take a seat and record the enrollment together, and never lose a confirmed one.", { x: 0.6, y: 4.95, w: 8.8, h: 0.4, fontSize: 12, italic: true, color: "C9D3E3" });

  s = slide("Workload: registration week, led by Q2 reads");
  s.addChart(pres.charts.BAR, [{ name: "Share", labels: ["Q2 enrollments by key", "Q4 directory / catalog", "Registration request (insert)", "Register: critical txn"], values: [65, 10, 15, 10] }], {
    ...chart, x: 0.4, y: 1.15, w: 4.9, h: 3.0, barDir: "bar", chartColors: [BLUE, "7F9CC9", ORANGE, GREEN], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0"%"',
    dataLabelFontSize: 11, catAxisLabelFontSize: 11, catAxisOrientation: "maxMin", valAxisMaxVal: 80, showLegend: false, barGapWidthPct: 45 });
  card(s, 5.6, 1.15, 3.9, 3.0);
  T(s, bullets(["Q2 is 5,000 of about 7,300 daily requests (68%)", "Registration week adds add/drop writes: 25% writes in total", "Critical op at 10%: visible, not dominant", "Q1, Q3, Q5, Q6 run 300 or fewer times a day, so they are left out"]), { x: 5.8, y: 1.3, w: 3.55, h: 2.8, fontSize: 13 });
  T(s, "Same script and mix for baseline and cluster · closed loop, no think time · 5 collections, 272,100 docs", { x: 0.5, y: 4.45, w: 9, h: 0.5, fontSize: 12, italic: true });

  s = slide(NOTES.slide_results_title);
  s.addChart(pres.charts.BAR, [{ name: "Throughput (ops/s)", labels: summary.map((r) => `${r.clients} client${r.clients === "1" ? "" : "s"}`), values: summary.map((r) => Number(r.throughput_ops_s)) }], {
    ...chart, x: 0.4, y: 1.1, w: 4.6, h: 3.4, barDir: "col", chartColors: [BLUE], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "#,##0",
    dataLabelFontSize: 11, showTitle: true, title: "Throughput (ops/s, mean of 3 runs)", titleFontSize: 12, catAxisLabelFontSize: 11, showLegend: false });
  s.addTable([hdr(["Clients", "ops/s", "avg ms", "p95 ms"]), ...summary.map((r) => [r.clients, num(r.throughput_ops_s), num(r.avg_latency_ms, 1), num(r.p95_latency_ms, 1)])],
    { ...tbl, x: 5.3, y: 1.2, w: 4.2, colW: [0.9, 1.1, 1.1, 1.1], align: "right", rowH: 0.32 });
  const reg = byOp.find((r) => r.clients === "16" && r.operation === "register"), rd = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments");
  card(s, 5.3, 3.05, 4.2, 1.45);
  T(s, [{ text: "At 16 clients", options: { bold: true, breakLine: true } }, { text: `Register (critical): p95 ${num(reg.p95_latency_ms)} ms`, options: { breakLine: true } },
    { text: `Q2 read: p95 ${num(rd.p95_latency_ms)} ms`, options: { breakLine: true } }, { text: "Errors in all runs: " + summary.reduce((a, r) => a + Number(r.errors), 0) }], { x: 5.5, y: 3.15, w: 3.9, h: 1.3, fontSize: 13 });
  T(s, "1 MongoDB node, 2 CPU / 2 GB · 10 s warm-up + 60 s measured · 3 interleaved repeats · " + NOTES.hardware_short, { x: 0.5, y: 4.7, w: 9, h: 0.35, fontSize: 11, italic: true });
  s.addNotes(NOTES.slide_results_notes);

  s = slide("Where it breaks, and what the cluster must achieve");
  card(s, 0.5, 1.15, 4.3, 3.75);
  T(s, "Expected bottleneck", { x: 0.7, y: 1.3, w: 3.9, h: 0.35, fontSize: 16, bold: true });
  T(s, bullets(NOTES.slide_bottleneck), { x: 0.7, y: 1.75, w: 3.95, h: 3.1, fontSize: 13 });
  T(s, "Targets (stated before building)", { x: 5.2, y: 1.3, w: 4.3, h: 0.35, fontSize: 16, bold: true });
  NOTES.slide_targets.forEach(([big, small], i) => {
    const y = 1.8 + i * 0.78;
    T(s, big, { x: 5.2, y, w: 1.05, h: 0.6, fontSize: 22, bold: true, valign: "middle", color: ORANGE });
    T(s, small, { x: 6.3, y, w: 3.2, h: 0.6, fontSize: 12, valign: "middle" });
  });

  s = slide("Design: three campus zones on replica sets");
  s.addImage({ path: path.join(REPO, "docs/build/slide_img/design_diagram.png"), x: 0.4, y: 1.1, w: 5.3, h: 2.98, altText: "Planned cluster diagram" });
  T(s, [{ text: "Shard key {campus: 1, sid: 1} + zones", options: { bold: true, breakLine: true } },
    ...bullets(["Same as our campus fragmentation: a student and their enrollments on one shard", "Q2 carries the full key, so it goes to one shard", "sid adds cardinality, so chunks can split inside a zone"], { fontSize: 12 })],
  { x: 5.95, y: 1.1, w: 3.6, h: 1.9, fontSize: 13 });
  card(s, 5.95, 3.1, 3.55, 1.0);
  T(s, [{ text: "Rejected: {cid} (by course)", options: { bold: true, breakLine: true } }, { text: "Helps Q3 (300/day) but turns Q2 (5,000/day) into scatter-gather. Hashed sid also rejected: no campus locality." }],
    { x: 6.1, y: 3.17, w: 3.3, h: 0.9, fontSize: 11 });
  T(s, "PSS replica sets · 3 config servers · mongos · courses and faculty unsharded on Main (payroll stays at Main) · critical op: txn, w:\"majority\", j:true", { x: 0.5, y: 4.3, w: 9, h: 0.6, fontSize: 12 });

  s = slide("In a partition, registration chooses consistency");
  [["Minority side", "Primary steps down within about 10 s. Registrations fail after a 5 s wtimeout with \"retry later\". No seat that could be rolled back."],
    ["Majority side", "Elects or keeps a primary. Registrations continue with w:\"majority\", so each acknowledged write is on 2 of 3 nodes and survives."],
    ["Reads (AP)", "Q2 and Q4 served from a reachable secondary, marked possibly stale. Retries are safe: a unique {sid, cid, semester} index blocks a second seat."]].forEach(([h, b], i) => {
    const x = 0.5 + i * 3.05;
    card(s, x, 1.2, 2.85, 2.3, LIGHT, [RED, GREEN, BLUE][i]);
    T(s, h, { x: x + 0.2, y: 1.35, w: 2.45, h: 0.4, fontSize: 16, bold: true });
    T(s, b, { x: x + 0.2, y: 1.8, w: 2.45, h: 1.65, fontSize: 13 });
  });
  T(s, "Why: an overbooked class or a lost registration harms a student; a pause of a few seconds only inconveniences them.", { x: 0.5, y: 3.8, w: 9, h: 0.5, fontSize: 14, italic: true });
}

// ---------------- Part B (8 slides) ----------------
function partB(pres, label) {
  const { T, card, bullets, hdr, tbl, chart, slide, titleSlide } = kit(pres, label);
  const cmp = readCsv("comparison.csv"), byOp = readCsv("comparison_by_op.csv");
  const probe = Object.fromEntries(readCsv("cluster_latency_probe.csv").map((r) => [r.test, r]));
  const repl = readCsv("replication_check.csv");
  const nEl = fs.readFileSync(path.join(REPO, "results", "cluster_elections.csv"), "utf8").split(/\r?\n/).filter((l) => /^s[MLF]\d,.*,PRIMARY$/.test(l)).length;
  const op = (n, o) => byOp.find((r) => r.clients === String(n) && r.operation === o);
  titleSlide("Part B: we built the cluster. On one laptop it is 10× slower, and here is why", "Part B: The Distributed Build",
    [["3 × 3", "shards × replica-set members\n(Main · Lahore · Faisalabad)"], ["272,100", "same documents as the baseline\n(seed 42)"], ["0", "workload code changed:\nonly MONGO_URI → mongos"]]);

  let s = slide("What we built: three campus zones on replica sets");
  s.addImage({ path: path.join(REPO, "docs/build/slide_img/cluster_diagram.png"), x: 0.4, y: 1.1, w: 5.4, h: 3.04, altText: "Cluster as built" });
  T(s, [{ text: "Reproducible from a clean clone", options: { bold: true, breakLine: true } },
    ...bullets(["docker compose -f docker-compose.cluster.yml up -d", "init service: 4 replica sets, add shards, zones", "generate.py shards the empty collections, then loads", "Shard key {campus, sid} + one zone per campus"], { fontSize: 12 })], { x: 6.05, y: 1.1, w: 3.5, h: 2.3, fontSize: 13 });
  card(s, 6.05, 3.4, 3.45, 1.15);
  T(s, [{ text: "Deviation from the design", options: { bold: true, breakLine: true } }, { text: "1 config server instead of 3: with 13 processes Docker swapped and crashed twice. A known single point of failure (Part C, T4)." }],
    { x: 6.2, y: 3.47, w: 3.2, h: 1.05, fontSize: 11 });
  T(s, "Unique index is {campus, sid, cid, semester}: a sharded unique index must start with the shard key.", { x: 0.5, y: 4.35, w: 5.4, h: 0.5, fontSize: 11, italic: true });
  s.addNotes("LIVE DEMO: docker compose -f docker-compose.cluster.yml ps ; docker compose -f docker-compose.cluster.yml exec mongos mongosh --quiet --eval \"sh.status()\"");

  s = slide("Distribution: 50 / 30 / 20, uneven on purpose");
  const enr = ["rsM", "rsL", "rsF"].map((rs) => Number(repl.find((r) => r.shard === rs && r.collection === "enrollments").count1));
  s.addChart(pres.charts.BAR, [{ name: "Enrollments", labels: ["rsM (Main)", "rsL (Lahore)", "rsF (Faisalabad)"], values: enr }], {
    ...chart, x: 0.4, y: 1.1, w: 4.8, h: 3.3, barDir: "col", chartColors: [BLUE, ORANGE, GREEN], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "#,##0", dataLabelFontSize: 12,
    showTitle: true, title: "enrollments.getShardDistribution(): documents per shard", titleFontSize: 12, catAxisLabelFontSize: 12, showLegend: false });
  card(s, 5.5, 1.15, 4.0, 3.3);
  T(s, bullets(["Zones pin each campus's key range to its own shard", "So each shard holds exactly its campus's share: 15k / 9k / 6k students", "The balancer cannot even it out: it must respect zones",
    "Price of locality: Main carries 50% of data and load, plus the unsharded courses and faculty", "Fix if Main overloads: add a 2nd shard to zone MAIN"]), { x: 5.7, y: 1.3, w: 3.65, h: 3.1, fontSize: 13 });
  s.addNotes("LIVE DEMO: docker compose -f docker-compose.cluster.yml exec mongos mongosh --quiet /cluster/show-distribution.js");

  s = slide("Replication: every member holds the same data");
  const rrows = [hdr(["Shard", "Collection", "Member 1", "Member 2", "Member 3", "Match"])];
  for (const rs of ["rsM", "rsL", "rsF"]) for (const coll of ["students", "enrollments"]) {
    const r = repl.find((x) => x.shard === rs && x.collection === coll);
    rrows.push([rs, coll, num(r.count1), num(r.count2), num(r.count3), r.match === "True" ? "yes" : "NO"]);
  }
  s.addTable(rrows, { ...tbl, x: 0.5, y: 1.15, w: 6.0, colW: [0.8, 1.3, 1.05, 1.05, 1.05, 0.75], align: "right" });
  card(s, 6.8, 1.15, 2.7, 2.45);
  T(s, bullets(["Counted directly on each mongod (directConnection), not through mongos", "All 6 collections match on all 9 shard members", "Script: src/verify_replication.py"]), { x: 6.95, y: 1.3, w: 2.45, h: 2.3, fontSize: 12 });

  s = slide("Routing: our main query goes to one shard");
  s.addTable([hdr(["Query", "Filter", "mongos stage", "Shards"]),
    ["Q2 enrollments (65%)", "{campus, sid}", { text: "SINGLE_SHARD", options: { bold: true, color: GREEN } }, "1 (rsL), 8 docs"],
    ["Q4 catalog, seat update", "{_id}", { text: "SINGLE_SHARD", options: { bold: true, color: GREEN } }, "1 (rsM)"],
    ["Q2 without campus", "{sid}", { text: "SHARD_MERGE", options: { bold: true, color: ORANGE } }, "3, scans 240,000"],
    ["Q3 course roster", "{cid, semester}", { text: "SHARD_MERGE", options: { bold: true, color: ORANGE } }, "3, 75 docs"]], { ...tbl, x: 0.5, y: 1.15, w: 9.0, colW: [2.6, 2.0, 2.2, 2.2] });
  T(s, bullets(["Yes, the shard key serves our most frequent query: Q2 carries {campus, sid}", "Every query in the timed workload is targeted; scatter-gather only for the roster (300/day) or a query that drops campus",
    "But the critical registration touches rsM (courses) + the student's shard → 2-phase commit for Lahore and Faisalabad students"]), { x: 0.5, y: 2.85, w: 9, h: 1.8, fontSize: 13 });
  s.addNotes("LIVE DEMO: docker compose -f docker-compose.cluster.yml run --rm tools python src/explain_routing.py");

  s = slide("Same benchmark: the cluster is about 10× slower");
  const labels = cmp.map((r) => `${r.clients}`);
  s.addChart(pres.charts.BAR, [{ name: "Baseline (1 node)", labels, values: cmp.map((r) => Number(r.baseline_ops_s)) }, { name: "Cluster", labels, values: cmp.map((r) => Number(r.cluster_ops_s)) }], {
    ...chart, x: 0.4, y: 1.05, w: 4.7, h: 3.5, barDir: "col", showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "#,##0", dataLabelFontSize: 10,
    showTitle: true, title: "Throughput (ops/s) by concurrent clients", titleFontSize: 12, catAxisLabelFontSize: 11, showLegend: true, legendPos: "b", legendFontSize: 10 });
  s.addTable([hdr(["Clients", "Base p95", "Cluster p95"]), ...cmp.map((r) => [r.clients, num(r.baseline_p95_ms), num(r.cluster_p95_ms)])], { ...tbl, x: 5.4, y: 1.15, w: 4.1, colW: [1.1, 1.5, 1.5], align: "right" });
  T(s, [{ text: "Latency in ms. ", options: { bold: true } }, { text: `Same script, mix, 10 s warm-up + 60 s, 3 repeats. Cluster errors: ${cmp.find((r) => r.clients === "16").cluster_errors}, all in one 16-client run.` }], { x: 5.4, y: 2.85, w: 4.1, h: 0.9, fontSize: 12 });
  T(s, `Registration ${num(op(16, "register").avg_ratio, 0)}× slower, Q2 ${num(op(16, "read_enrollments").avg_ratio, 0)}× slower at 16 clients`, { x: 5.4, y: 3.8, w: 4.1, h: 0.7, fontSize: 14, bold: true, color: RED });

  s = slide("Why: four costs, measured one at a time");
  [["Router hop", `${probe.q2_via_mongos.median_ms} ms`, `vs ${probe.q2_direct_shard.median_ms} ms straight to the shard (Q2 median)`],
    ["Replication", `${probe.insert_wmajority.median_ms} ms`, `w:"majority" insert vs ${probe.insert_w1.median_ms} ms with w:1`],
    ["2-phase commit", `${probe.register_cross_shard.median_ms} ms`, `cross-shard registration vs ${probe.register_local.median_ms} ms on one shard. 50% of registrations, not the 20% we predicted`],
    ["Shared CPU", "~1.5 vCPU", "used by the idle cluster: 11 mongo processes on 2 physical cores; the client got ~24% CPU"]].forEach(([h, big, txt], i) => {
    const y = 1.1 + i * 0.85;
    card(s, 0.5, y, 9.0, 0.75);
    T(s, h, { x: 0.7, y: y + 0.1, w: 1.9, h: 0.55, fontSize: 15, bold: true, valign: "middle" });
    T(s, big, { x: 2.6, y: y + 0.1, w: 1.6, h: 0.55, fontSize: 20, bold: true, valign: "middle", color: ORANGE });
    T(s, txt, { x: 4.3, y: y + 0.1, w: 5.1, h: 0.55, fontSize: 12, valign: "middle" });
  });
  T(s, `Surprise: ${nEl} elections with nothing killed. CPU-starved members missed heartbeats > 10 s; the priority-2 member then took the primary back (2nd election).`, { x: 0.5, y: 4.55, w: 9, h: 0.55, fontSize: 12, bold: true, color: RED });

  s = slide("On separate machines, and what we change");
  card(s, 0.5, 1.15, 4.35, 3.4);
  T(s, "What would change", { x: 0.7, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true });
  T(s, bullets(["Each shard gets its own CPU, disk and cache: idle overhead stops competing with work", "Three primaries take writes in parallel, so throughput grows with shards", "No CPU starvation, no spurious elections", "Router hop and majority ack stay: ~1 LAN round trip each (< 1 ms)"]), { x: 0.7, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });
  card(s, 5.15, 1.15, 4.35, 3.4);
  T(s, "What we change next", { x: 5.35, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true });
  T(s, bullets(["Put courses in the campus zones ({campus, _id}): home-campus registration becomes single-shard", "Equal member priorities: no second election after a failover", "Keep w:\"majority\" for registration: correctness is the target, not speed on one laptop", "Part C: kill primaries, partition members, race for the last seat"]), { x: 5.35, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });
}

// ---------------- Part C (8 slides) ----------------
function partC(pres, label) {
  const { T, card, bullets, hdr, tbl, chart, slide, titleSlide } = kit(pres, label);
  const t1 = readCsv("t1_results.csv"), t2 = readCsv("t2_results.csv"), t3 = readCsv("t3_results.csv");
  const inv = readCsv("invariants_after_tests.csv")[0], byOp = readCsv("comparison_by_op.csv");
  const L = t1.filter((r) => r.run.startsWith("t1_rsL")), M = t1.filter((r) => r.run.startsWith("t1_rsM"));
  const w1 = t2.find((r) => r.write_concern === "w:1"), wm = t2.find((r) => r.write_concern === "w:majority");
  const safe = t3.find((r) => r.mode === "safe"), unsafe = t3.find((r) => r.mode === "unsafe");
  titleSlide("Part C: we broke the cluster four ways. With w:\"majority\" no confirmed registration was lost", "Part C: Break It & Prove It",
    [["0", `of ${num(sum(t1, "acked"))} acknowledged writes lost\nwhen a primary was killed`], [w1.acknowledged_lost, "registrations lost with w:1\nin a 35 s partition (0 with majority)"], [unsafe.extra_seats_sold, "seats oversold without the safeguard\n(0 with it)"]]);

  let s = slide("Live T1: you pick a shard, we kill its primary");
  [["1", "Find the primary", "bash tests/find_primary.sh rsL"], ["2", "Write through mongos, then kill it", "bash tests/t1_primary_failure.sh rsL\n(3 campus threads, w:\"majority\"; docker compose kill after 30 s)"],
    ["3", "Watch the election", "the script prints the new primary 15 s after the kill"], ["4", "Verify", "acknowledged vs stored, lost, errors and longest pause per campus"]].forEach(([n, h, cmd], i) => {
    const y = 1.1 + i * 0.95;
    card(s, 0.5, y, 9, 0.82);
    T(s, n, { x: 0.65, y: y + 0.12, w: 0.5, h: 0.6, fontSize: 26, bold: true, valign: "middle", color: ORANGE });
    T(s, h, { x: 1.25, y: y + 0.12, w: 2.6, h: 0.6, fontSize: 15, bold: true, valign: "middle" });
    T(s, cmd, { x: 3.9, y: y + 0.08, w: 5.5, h: 0.68, fontSize: 12, fontFace: "Courier New", valign: "middle" });
  });
  s.addNotes("Run with the cluster already up. About 2.5 minutes. Expected: 0 lost, the killed shard's campus pauses about 15-20 s, the others keep going.");

  s = slide("T1: 0 lost; the pause stays local, except Main");
  const row = (r) => [r.campus === "M" ? "Main" : r.campus === "L" ? "Lahore" : "Faisalabad", r.acked, r.lost, r.errors, { text: `${num(r.longest_pause_s, 1)} s`, options: { bold: r.target_shard === "True" } }];
  s.addTable([hdr(["Kill sL1 (rsL)", "Acked", "Lost", "Errors", "Pause"]), ...L.map(row)], { ...tbl, x: 0.5, y: 1.15, w: 4.3, colW: [1.4, 0.8, 0.6, 0.7, 0.8], align: "right" });
  s.addTable([hdr(["Kill sM1 (rsM)", "Acked", "Lost", "Errors", "Pause"]), ...M.map(row)], { ...tbl, x: 5.2, y: 1.15, w: 4.3, colW: [1.4, 0.8, 0.6, 0.7, 0.8], align: "right" });
  T(s, bullets(["Lahore's write blocked ~17 s, then the retryable write finished on the new primary: no error", "Killing Main pauses every campus ~21 s: every registration takes its seat on the courses, which live on rsM",
    "2 writes reported an error but had committed: fixed _ids make the retry a harmless duplicate"]), { x: 0.5, y: 2.75, w: 9, h: 2.2, fontSize: 13 });

  s = slide("T2: in a partition, w:1 lost 332 confirmed registrations");
  s.addChart(pres.charts.BAR, [{ name: "Acknowledged", labels: ["w:1", "w:\"majority\""], values: [Number(w1.acked_total), Number(wm.acked_total)] },
    { name: "Survived after reconnect", labels: ["w:1", "w:\"majority\""], values: [Number(w1.survived_total), Number(wm.survived_total)] }], {
    ...chart, x: 0.4, y: 1.05, w: 4.6, h: 3.5, barDir: "col", showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 12, catAxisLabelFontSize: 13, showLegend: true, legendPos: "b", legendFontSize: 11 });
  card(s, 5.3, 1.1, 4.2, 3.45);
  T(s, bullets(["rsM primary cut off for 35 s; the client stays on its side", `w:1: it kept acknowledging for ${w1.last_ack_after_isolation_s} s, then the rejoin rolled back ${w1.acknowledged_lost} acknowledged registrations`,
    "w:\"majority\": nothing acknowledged during the partition (WriteConcernFailed / NotWritablePrimary) → 0 lost", "Our design: w:\"majority\" for registration. A retry is fine, a vanished seat is not"]), { x: 5.5, y: 1.25, w: 3.85, h: 3.2, fontSize: 13 });

  s = slide("T3: 8 clients, 1 seat, 20 rounds");
  [[safe, "With the safeguard", "One conditional atomic update {enrolled < capacity} → $inc, in a w:\"majority\" transaction"],
    [unsafe, "Without (extra credit)", "Read enrolled, check in the app, then $set enrolled + 1. No transaction, w:1"]].forEach(([r, h, d], i) => {
    const x = 0.5 + i * 4.6;
    card(s, x, 1.15, 4.4, 3.4, i ? "FCEFEA" : "EAF5EE", i ? RED : GREEN);
    T(s, h, { x: x + 0.2, y: 1.3, w: 4.0, h: 0.4, fontSize: 17, bold: true });
    T(s, d, { x: x + 0.2, y: 1.75, w: 4.0, h: 0.7, fontSize: 12 });
    T(s, `${r.registrations_granted} students`, { x: x + 0.2, y: 2.55, w: 4.0, h: 0.6, fontSize: 30, bold: true, color: i ? RED : GREEN });
    T(s, `for ${r.rounds} seats · ${r.extra_seats_sold} oversold · counter wrong in ${r.rounds_counter_wrong} rounds`, { x: x + 0.2, y: 3.2, w: 4.0, h: 0.4, fontSize: 13 });
    T(s, i ? "The counter still says \"full\": each client read 99 and wrote 100 (lost update), so the overbooking is hidden"
      : `After all tests: ${inv.courses_checked} courses, ${inv.courses_over_capacity} over capacity, ${inv.courses_counter_mismatch} counters wrong`, { x: x + 0.2, y: 3.65, w: 4.0, h: 0.8, fontSize: 12, italic: true });
  });

  s = slide("T4: single points of failure, and how to remove them");
  s.addTable([hdr(["Component", "What we saw", "Production fix"]),
    ["Config server (1 member) - tested", "Killed: every read and write via mongos failed, sharding timed out; back 6 s after restart", "3-member config replica set on separate machines"],
    ["mongos (1 router) - tested", "Restarted while config was down: never served again, total outage", "One mongos per app server; drivers list several"],
    ["Courses on rsM", "Main's failover paused all campuses 21 s (T1)", "Shard courses by {campus, _id} into the zones"],
    ["One laptop", "CPU starvation alone caused elections (Part B)", "Members on separate hosts / campuses"]], { ...tbl, x: 0.5, y: 1.15, w: 9, colW: [2.4, 3.6, 3.0], rowH: 0.55, valign: "middle" });

  s = slide("Scorecard against our Part A targets");
  const q2p95 = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments").cluster_p95_ms;
  const st = (t) => ({ text: t, options: { bold: true, color: t === "Met" ? GREEN : t === "Not met" ? RED : ORANGE } });
  s.addTable([hdr(["Target", "Result", "Status"]),
    ["T1 0 acknowledged registrations lost", `0 of ${sum(t1, "acked_registrations")} lost (T1); 0 with majority (T2)`, st("Met")],
    ["T2 Write pause ≤ 15 s", `${num(L.find((r) => r.target_shard === "True").longest_pause_s, 1)} s (rsL), ${num(M.find((r) => r.target_shard === "True").longest_pause_s, 1)} s (rsM)`, st("Not met")],
    ["T3 Other campuses unaffected", "rsL kill: yes. rsM kill: all paused ~21 s", st("Partly met")],
    ["T4 Never overbooked", `0 oversold; ${inv.courses_checked} courses consistent`, st("Met")],
    ["T5 Q2 p95 ≤ 70 ms at 16 clients", `${num(q2p95)} ms on one laptop`, st("Not met")]], { ...tbl, fontSize: 13, x: 0.5, y: 1.15, w: 9, colW: [3.3, 4.2, 1.5], rowH: 0.5, valign: "middle" });
  T(s, "Correctness targets met; availability and speed targets missed because of placement (courses on Main, one machine).", { x: 0.5, y: 4.4, w: 9, h: 0.5, fontSize: 13, italic: true });

  s = slide("Recommendations and lessons");
  card(s, 0.5, 1.15, 4.35, 3.45);
  T(s, "Recommendations", { x: 0.7, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true });
  T(s, bullets(["w:\"majority\" for anything a user is told is done", "Check-and-increment in one conditional atomic update", "Fixed _ids + unique index: every retry is safe", "Shard courses into the campus zones", "3 config servers, a mongos per app server, separate hosts"]), { x: 0.7, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });
  card(s, 5.15, 1.15, 4.35, 3.45);
  T(s, "What we learned", { x: 5.35, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true });
  T(s, bullets(["Two settings chosen on paper decided correctness, and both held under every failure", "Placement decides availability and speed: that is where we fell short", "Measure each cost on its own: it is what let us explain every surprise"]), { x: 5.35, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });
}

// ---------------- write the decks ----------------
async function write(name, title, fill) {
  const pres = newDeck(title);
  fill(pres);
  const out = path.join(REPO, "docs", `${name}.pptx`);
  await pres.writeFile({ fileName: out });
  await applyTheme(out, THEME);
  console.log("Wrote", out);
}
(async () => {
  await write("Part A Presentation", "Part A: Design and Baseline", (p) => partA(p, "Part A"));
  await write("Part B Presentation", "Part B: The Distributed Build", (p) => partB(p, "Part B"));
  await write("Part C Presentation", "Part C: Break It & Prove It", (p) => partC(p, "Part C"));
  await write("Final Presentation", "Riphah Distributed Database: Final Presentation", (p) => {
    kit(p, "Final").titleSlide("Riphah Distributed Database: design, build, and break", "Final Presentation: Parts A, B and C",
      [["272,100", "documents on 3 campus shards\n× 3-member replica sets"], ["0", "acknowledged registrations lost\nwith w:\"majority\""], ["2 of 5", "targets met, 1 partly\n(scorecard in Part C)"]]);
    partA(p, "Final · Part A"); partB(p, "Final · Part B"); partC(p, "Final · Part C");
  });
})();
