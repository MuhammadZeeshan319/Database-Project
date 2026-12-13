// Builds docs/Slides_Deliverable1.pptx (6 slides) from the results CSVs.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const REPO = process.argv[2];
const NOTES = JSON.parse(fs.readFileSync(path.join(__dirname, "doc_notes.json"), "utf8"));
const readCsv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(REPO, "results", f), "utf8").trim().split(/\r?\n/);
  const k = h.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").map((v, i) => [k[i], v])));
};
const summary = readCsv("baseline.csv");
const byOp = readCsv("baseline_by_op.csv");

const THEME = {
  name: "Riphah Navy Gold", headFontFace: "Cambria", bodyFontFace: "Calibri",
  colors: { dk1: "1B2333", lt1: "FFFFFF", dk2: "1E2F5A", lt2: "EEF2F8",
    accent1: "1E2F5A", accent2: "D9A43A", accent3: "4F7CC0", accent4: "3A9A5B", accent5: "B4462E", accent6: "8A8F98",
    hlink: "2A5599", folHlink: "6D4C9A" },
};
const HEX = THEME.colors;
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Riphah Distributed Database - Deliverable 1";
const C = pres.SchemeColor;

pres.defineSlideMaster({
  title: "TITLE_DARK", background: { color: C.text2 },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.6, y: 1.25, w: 8.8, h: 1.3, fontSize: 38, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } }],
});
pres.defineSlideMaster({
  title: "CONTENT", background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9, h: 0.65, fontSize: 26, bold: true, color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "Riphah ADB Project · Deliverable 1", options: { x: 0.5, y: 5.25, w: 5, h: 0.25, fontSize: 9, color: C.accent6, margin: 0 } } },
  ],
  slideNumber: { x: 9.0, y: 5.25, w: 0.5, h: 0.25, fontSize: 9, color: C.accent6, align: "right" },
});

const T = (slide, text, o) => slide.addText(text, { isTextBox: true, fontSize: 14, color: C.text1, valign: "top", margin: 0, ...o });
const card = (slide, x, y, w, h, fill) => slide.addShape(pres.shapes.ROUNDED_RECTANGLE,
  { x, y, w, h, rectRadius: 0.08, fill: { color: fill || C.background2 }, line: { color: fill || C.background2 } });
const bullets = (items, o = {}) => items.map((t, i) => ({
  text: t, options: { bullet: { indent: 14 }, paraSpaceAfter: 5, breakLine: i < items.length - 1, ...o } }));
const num = (v, d = 0) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

// ---------- 1. Title + scenario ----------
pres.addSection({ title: "Problem" });
let s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Problem" });
s.addText("Riphah: one overloaded server, three campuses", { placeholder: "title" });
T(s, "Deliverable 1: Design & Baseline  ·  Muhammad Zeeshan · Farhan Ahmed · Subhan Ahmed", { x: 0.6, y: 2.65, w: 8.8, h: 0.35, fontSize: 14, color: C.accent2 });
[["30,000", "students\nMain 15k · Lahore 9k · Fsd 6k"], ["240,000", "enrollment records"], ["272,100", "documents generated\n(seed 42, reproducible)"]].forEach(([n, l], i) => {
  const x = 0.6 + i * 3.0;
  T(s, n, { x, y: 3.35, w: 2.7, h: 0.6, fontSize: 32, bold: true, color: C.background1, fontFace: "Cambria" });
  T(s, l, { x, y: 3.95, w: 2.7, h: 0.6, fontSize: 12, color: "CADCFC" });
});
T(s, "github.com/MuhammadZeeshan319/Database-Project", { x: 0.6, y: 0.45, w: 8.8, h: 0.3, fontSize: 12, color: "CADCFC" });
T(s, "Critical operation: course registration. Take a seat and record the enrollment together, and never lose a confirmed one.",
  { x: 0.6, y: 4.75, w: 8.8, h: 0.4, fontSize: 13, italic: true, color: C.background1 });
s.addNotes("All data is on one server at Main; during registration week it overloads and the other campuses wait on WAN round trips. Our critical operation is registration: seat check plus enrollment must be atomic and durable.");

// ---------- 2. Workload ----------
pres.addSection({ title: "Workload" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Workload" });
s.addText("Workload: registration week, led by Q2 reads", { placeholder: "title" });
s.addChart(pres.charts.BAR, [{ name: "Share", labels: ["Q2 enrollments by key", "Q4 directory / catalog", "Registration request (insert)", "Register: critical txn"], values: [65, 10, 15, 10] }], {
  x: 0.4, y: 1.15, w: 4.9, h: 3.0, barDir: "bar", chartColors: [HEX.accent1, HEX.accent3, HEX.accent6, HEX.accent2],
  showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0"%"', dataLabelFontSize: 11, dataLabelColor: HEX.dk1,
  catAxisLabelFontSize: 11, catAxisLabelColor: HEX.dk1, catAxisOrientation: "maxMin", valAxisHidden: true, valAxisMaxVal: 80,
  valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 45,
  catAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
});
card(s, 5.6, 1.15, 3.9, 3.0);
T(s, bullets([
  "Q2 is 5,000 of about 7,300 daily requests (68%)",
  "Registration week adds add/drop writes: 25% writes in total",
  "Critical op at 10%: visible, not dominant",
  "Q1, Q3, Q5, Q6 run 300 or fewer times a day, so they are left out",
]), { x: 5.8, y: 1.3, w: 3.55, h: 2.8, fontSize: 13 });
T(s, "Same script and mix for baseline and cluster · closed loop, no think time · 5 collections, 272,100 docs",
  { x: 0.5, y: 4.45, w: 9, h: 0.5, fontSize: 12, color: C.accent6, italic: true });
s.addNotes("Mix justified from the daily counts in our design brief. Registration week is when the current system fails, so we load the write path more than an average day.");

// ---------- 3. Baseline results ----------
pres.addSection({ title: "Baseline" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Baseline" });
s.addText(NOTES.slide_results_title, { placeholder: "title" });
const labels = summary.map((r) => `${r.clients} client${r.clients === "1" ? "" : "s"}`);
s.addChart(pres.charts.BAR, [{ name: "Throughput (ops/s)", labels, values: summary.map((r) => Number(r.throughput_ops_s)) }], {
  x: 0.4, y: 1.1, w: 4.6, h: 3.4, barDir: "col", chartColors: [HEX.accent1], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: "#,##0", dataLabelFontSize: 11, dataLabelColor: HEX.dk1, showTitle: true, title: "Throughput (ops/s, mean of 3 runs)",
  titleFontSize: 12, titleColor: HEX.dk1, catAxisLabelFontSize: 11, catAxisLabelColor: HEX.dk1, valAxisHidden: true,
  valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: false,
  titleFontFace: "+mn-lt", catAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
});
const rows = [["Clients", "ops/s", "avg ms", "p95 ms"].map((h) => ({ text: h, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 } } })),
  ...summary.map((r) => [r.clients, num(r.throughput_ops_s), num(r.avg_latency_ms, 1), num(r.p95_latency_ms, 1)])];
s.addTable(rows, { x: 5.3, y: 1.2, w: 4.2, colW: [0.9, 1.1, 1.1, 1.1], fontSize: 12, fontFace: "Calibri", color: HEX.dk1,
  border: { type: "solid", pt: 0.75, color: "B7C3D6" }, align: "right", rowH: 0.32 });
const reg = byOp.find((r) => r.clients === "16" && r.operation === "register");
const rd = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments");
card(s, 5.3, 3.05, 4.2, 1.45);
T(s, [{ text: "At 16 clients", options: { bold: true, breakLine: true } },
  { text: `Register (critical): p95 ${num(reg.p95_latency_ms)} ms`, options: { breakLine: true } },
  { text: `Q2 read: p95 ${num(rd.p95_latency_ms)} ms`, options: { breakLine: true } },
  { text: "Errors in all runs: " + summary.reduce((a, r) => a + Number(r.errors), 0) }],
{ x: 5.5, y: 3.15, w: 3.9, h: 1.3, fontSize: 13 });
T(s, "1 MongoDB node, 2 CPU / 2 GB · 10 s warm-up + 60 s measured · 3 interleaved repeats · " + NOTES.hardware_short,
  { x: 0.5, y: 4.7, w: 9, h: 0.35, fontSize: 11, color: C.accent6, italic: true });
s.addNotes(NOTES.slide_results_notes);

// ---------- 4. Bottleneck + targets ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Baseline" });
s.addText("Where it breaks, and what the cluster must achieve", { placeholder: "title" });
card(s, 0.5, 1.15, 4.3, 3.75);
T(s, "Expected bottleneck", { x: 0.7, y: 1.3, w: 3.9, h: 0.35, fontSize: 16, bold: true, color: C.accent1, fontFace: "Cambria" });
T(s, bullets(NOTES.slide_bottleneck), { x: 0.7, y: 1.75, w: 3.95, h: 3.1, fontSize: 13 });
T(s, "Targets (stated before building)", { x: 5.2, y: 1.3, w: 4.3, h: 0.35, fontSize: 16, bold: true, color: C.accent1, fontFace: "Cambria" });
NOTES.slide_targets.forEach(([big, small], i) => {
  const y = 1.8 + i * 0.78;
  T(s, big, { x: 5.2, y, w: 1.05, h: 0.6, fontSize: 22, bold: true, color: C.accent2, fontFace: "Cambria", valign: "middle" });
  T(s, small, { x: 6.3, y, w: 3.2, h: 0.6, fontSize: 12, valign: "middle" });
});
s.addNotes("Targets are fixed now so Deliverable 3 can pass or fail them. The pause target comes from the 10 s election timeout plus driver retry.");

// ---------- 5. Design ----------
pres.addSection({ title: "Design" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Design" });
s.addText("Design: three campus zones on replica sets", { placeholder: "title" });
s.addImage({ path: path.join(REPO, "docs/design_diagram.png"), x: 0.4, y: 1.05, w: 5.3, h: 2.98, altText: "Cluster diagram: mongos, config servers, three shards each with primary and two secondaries" });
T(s, [{ text: "Shard key {campus: 1, sid: 1} + zones", options: { bold: true, color: C.accent1, breakLine: true } },
  ...bullets(["Same as our campus fragmentation: a student and their enrollments on one shard",
    "Q2 carries the full key, so it goes to one shard",
    "sid adds cardinality, so chunks can split inside a zone"], { fontSize: 12 })],
{ x: 5.95, y: 1.1, w: 3.6, h: 1.9, fontSize: 13 });
card(s, 5.95, 3.1, 3.55, 1.0, "F7EBD3");
T(s, [{ text: "Rejected: {cid} (by course)", options: { bold: true, breakLine: true } },
  { text: "Helps Q3 (300/day) but turns Q2 (5,000/day) into scatter-gather. Hashed sid also rejected: no campus locality." }],
{ x: 6.1, y: 3.17, w: 3.3, h: 0.9, fontSize: 11 });
T(s, "PSS replica sets · 3 config servers · mongos · courses and faculty unsharded on Main (payroll stays at Main) · critical op: txn, w:\"majority\", j:true",
  { x: 0.5, y: 4.3, w: 9, h: 0.6, fontSize: 12, color: C.text1 });
s.addNotes("Zone ranges: campus M from MinKey to MaxKey of sid pinned to shard M, and the same for L and F. About 20% of registrations are cross-shard and use two-phase commit.");

// ---------- 6. CAP ----------
pres.addSection({ title: "Consistency" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Consistency" });
s.addText("In a partition, registration chooses consistency", { placeholder: "title" });
const cols = [
  ["Minority side", "Primary steps down within about 10 s. Registrations fail after a 5 s wtimeout with \"retry later\". No seat that could be rolled back."],
  ["Majority side", "Elects or keeps a primary. Registrations continue with w:\"majority\", so each acknowledged write is on 2 of 3 nodes and survives."],
  ["Reads (AP)", "Q2 and Q4 served from a reachable secondary, marked possibly stale. Retries are safe: a unique {sid, cid, semester} index blocks a second seat."],
];
cols.forEach(([h, b], i) => {
  const x = 0.5 + i * 3.05;
  card(s, x, 1.2, 2.85, 2.2, i === 2 ? "E6F3EA" : C.background2);
  T(s, h, { x: x + 0.2, y: 1.35, w: 2.45, h: 0.4, fontSize: 16, bold: true, color: C.accent1, fontFace: "Cambria" });
  T(s, b, { x: x + 0.2, y: 1.8, w: 2.45, h: 1.95, fontSize: 13 });
});
T(s, "Why: an overbooked class or a lost registration harms a student; a pause of a few seconds only inconveniences them.",
  { x: 0.5, y: 3.75, w: 9, h: 0.5, fontSize: 14, italic: true, color: C.accent1 });
s.addNotes("w:1 writes on an isolated primary can be rolled back after it rejoins; this is why only the non-critical request inserts use w:1.");

const out = path.join(REPO, "docs", "Slides_Deliverable1.pptx");
pres.writeFile({ fileName: out }).then(async () => { await applyTheme(out, THEME); console.log("Wrote", out); });
