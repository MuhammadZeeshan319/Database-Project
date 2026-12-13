// Builds docs/Slides_Deliverable3.pptx (8 slides) from the test result CSVs.
//   PPTX_SKILL=<pptx skill dir> node docs/build/build_slides_d3.js <repo>
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const REPO = process.argv[2];
const readCsv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(REPO, "results", f), "utf8").trim().split(/\r?\n/);
  const k = h.split(",");
  return rows.map((r) => Object.fromEntries(r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, k.length)
    .map((v, i) => [k[i], v.replace(/,$/, "").replace(/^"|"$/g, "")])));
};
const t1 = readCsv("t1_results.csv"), t2 = readCsv("t2_results.csv"), t3 = readCsv("t3_results.csv");
const inv = readCsv("invariants_after_tests.csv")[0];
const byOp = readCsv("comparison_by_op.csv");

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
pres.title = "Riphah Distributed Database - Deliverable 3";
const C = pres.SchemeColor;
pres.defineSlideMaster({ title: "TITLE_DARK", background: { color: C.text2 },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.6, y: 1.1, w: 8.8, h: 1.45, fontSize: 34, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } }] });
pres.defineSlideMaster({ title: "CONTENT", background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9, h: 0.65, fontSize: 26, bold: true, color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "Riphah ADB Project · Deliverable 3", options: { x: 0.5, y: 5.25, w: 5, h: 0.25, fontSize: 9, color: C.accent6, margin: 0 } } }],
  slideNumber: { x: 9.0, y: 5.25, w: 0.5, h: 0.25, fontSize: 9, color: C.accent6, align: "right" } });

const T = (slide, text, o) => slide.addText(text, { isTextBox: true, fontSize: 14, color: C.text1, valign: "top", margin: 0, ...o });
const card = (slide, x, y, w, h, fill) => slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill || C.background2 }, line: { color: fill || C.background2 } });
const bullets = (items, o = {}) => items.map((t, i) => ({ text: t, options: { bullet: { indent: 14 }, paraSpaceAfter: 5, breakLine: i < items.length - 1, ...o } }));
const num = (v, d = 0) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const hdr = (cols) => cols.map((h) => ({ text: h, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 } } }));
const tblOpts = { fontSize: 12, fontFace: "Calibri", color: HEX.dk1, border: { type: "solid", pt: 0.75, color: "B7C3D6" }, rowH: 0.3 };
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k]), 0);
const L = t1.filter((r) => r.run.startsWith("t1_rsL")), M = t1.filter((r) => r.run.startsWith("t1_rsM"));
const w1 = t2.find((r) => r.write_concern === "w:1"), wm = t2.find((r) => r.write_concern === "w:majority");
const safe = t3.find((r) => r.mode === "safe"), unsafe = t3.find((r) => r.mode === "unsafe");

// 1 Title
let s = pres.addSlide({ masterName: "TITLE_DARK" });
s.addText("We broke the cluster four ways. With w:\"majority\" no confirmed registration was lost", { placeholder: "title" });
T(s, "Deliverable 3: Break It & Prove It  ·  Muhammad Zeeshan · Farhan Ahmed · Subhan Ahmed", { x: 0.6, y: 2.7, w: 8.8, h: 0.35, fontSize: 14, color: C.accent2 });
[["0", `of ${num(sum(t1, "acked"))} acknowledged writes lost\nwhen a primary was killed`], [w1.acknowledged_lost, "registrations lost with w:1\nin a 35 s partition (0 with majority)"], [unsafe.extra_seats_sold, "seats oversold without the safeguard\n(0 with it)"]].forEach(([n, l], i) => {
  const x = 0.6 + i * 3.0;
  T(s, String(n), { x, y: 3.4, w: 2.7, h: 0.6, fontSize: 32, bold: true, color: C.background1, fontFace: "Cambria" });
  T(s, l, { x, y: 4.0, w: 2.8, h: 0.7, fontSize: 12, color: "CADCFC" });
});
T(s, "github.com/MuhammadZeeshan319/Database-Project", { x: 0.6, y: 0.45, w: 8.8, h: 0.3, fontSize: 12, color: "CADCFC" });

// 2 Live T1
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Live T1: you pick a shard, we kill its primary", { placeholder: "title" });
const steps = [
  ["1", "Find the primary", "bash tests/find_primary.sh rsL"],
  ["2", "Write through mongos, then kill it", "bash tests/t1_primary_failure.sh rsL\n(3 campus threads, w:\"majority\"; docker compose kill after 30 s)"],
  ["3", "Watch the election", "the script prints the new primary 15 s after the kill"],
  ["4", "Verify", "acknowledged vs stored, lost, errors and longest pause per campus"],
];
steps.forEach(([n, h, cmd], i) => {
  const y = 1.1 + i * 0.95;
  card(s, 0.5, y, 9, 0.82);
  T(s, n, { x: 0.65, y: y + 0.12, w: 0.5, h: 0.6, fontSize: 26, bold: true, color: C.accent2, fontFace: "Cambria", valign: "middle" });
  T(s, h, { x: 1.25, y: y + 0.12, w: 2.6, h: 0.6, fontSize: 15, bold: true, color: C.accent1, valign: "middle" });
  T(s, cmd, { x: 3.9, y: y + 0.08, w: 5.5, h: 0.68, fontSize: 12, fontFace: "Consolas", valign: "middle" });
});
s.addNotes("Run on the presentation laptop with the cluster already up. The whole run takes about 2.5 minutes. Expected: 0 lost, the killed shard's campus pauses about 15-20 s, the other campuses keep going.");

// 3 T1 results
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("T1: 0 lost; the pause stays local, except Main", { placeholder: "title" });
const row = (r) => [r.campus === "M" ? "Main" : r.campus === "L" ? "Lahore" : "Faisalabad", r.acked, r.lost, r.errors,
  { text: `${num(r.longest_pause_s, 1)} s`, options: { bold: r.target_shard === "True", color: r.target_shard === "True" ? HEX.accent5 : HEX.dk1 } }];
s.addTable([hdr(["Kill sL1 (rsL)", "Acked", "Lost", "Errors", "Pause"]), ...L.map(row)], { ...tblOpts, x: 0.5, y: 1.15, w: 4.3, colW: [1.4, 0.8, 0.6, 0.7, 0.8], align: "right" });
s.addTable([hdr(["Kill sM1 (rsM)", "Acked", "Lost", "Errors", "Pause"]), ...M.map(row)], { ...tblOpts, x: 5.2, y: 1.15, w: 4.3, colW: [1.4, 0.8, 0.6, 0.7, 0.8], align: "right" });
T(s, bullets([
  "Lahore's write blocked ~17 s, then the retryable write finished on the new primary: no error",
  "Killing Main pauses every campus ~21 s: every registration takes its seat on the courses, which live on rsM",
  "2 writes reported an error but had committed: fixed _ids make the retry a harmless duplicate",
]), { x: 0.5, y: 2.75, w: 9, h: 2.2, fontSize: 13 });

// 4 T2
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("T2: in a partition, w:1 lost 332 confirmed registrations", { placeholder: "title" });
s.addChart(pres.charts.BAR, [
  { name: "Acknowledged", labels: ["w:1", "w:\"majority\""], values: [Number(w1.acked_total), Number(wm.acked_total)] },
  { name: "Survived after reconnect", labels: ["w:1", "w:\"majority\""], values: [Number(w1.survived_total), Number(wm.survived_total)] }], {
  x: 0.4, y: 1.05, w: 4.6, h: 3.5, barDir: "col", chartColors: [HEX.accent3, HEX.accent4], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFontSize: 12, dataLabelColor: HEX.dk1, catAxisLabelFontSize: 13, catAxisLabelColor: HEX.dk1, valAxisHidden: true,
  valGridLine: { style: "none" }, catGridLine: { style: "none" }, showLegend: true, legendPos: "b", legendFontSize: 11,
  catAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt" });
card(s, 5.3, 1.1, 4.2, 3.45);
T(s, bullets([
  `rsM primary cut off for 35 s; the client stays on its side`,
  `w:1: it kept acknowledging for ${w1.last_ack_after_isolation_s} s, then the rejoin rolled back ${w1.acknowledged_lost} acknowledged registrations`,
  `w:"majority": nothing acknowledged during the partition (WriteConcernFailed / NotWritablePrimary) → 0 lost`,
  "Our design: w:\"majority\" for registration. A retry is fine, a vanished seat is not",
]), { x: 5.5, y: 1.25, w: 3.85, h: 3.2, fontSize: 13 });

// 5 T3
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("T3: 8 clients, 1 seat, 20 rounds", { placeholder: "title" });
[[safe, "With the safeguard", "One conditional atomic update {enrolled < capacity} → $inc, in a w:\"majority\" transaction", "E6F3EA", HEX.accent4],
  [unsafe, "Without (extra credit)", "Read enrolled, check in the app, then $set enrolled + 1. No transaction, w:1", "FBE9E5", HEX.accent5]].forEach(([r, h, d, fill, col], i) => {
  const x = 0.5 + i * 4.6;
  card(s, x, 1.15, 4.4, 3.4, fill);
  T(s, h, { x: x + 0.2, y: 1.3, w: 4.0, h: 0.4, fontSize: 17, bold: true, color: C.accent1, fontFace: "Cambria" });
  T(s, d, { x: x + 0.2, y: 1.75, w: 4.0, h: 0.7, fontSize: 12 });
  T(s, `${r.registrations_granted} students`, { x: x + 0.2, y: 2.55, w: 4.0, h: 0.6, fontSize: 30, bold: true, color: col, fontFace: "Cambria" });
  T(s, `for ${r.rounds} seats · ${r.extra_seats_sold} oversold · counter wrong in ${r.rounds_counter_wrong} rounds`, { x: x + 0.2, y: 3.2, w: 4.0, h: 0.4, fontSize: 13 });
  if (i === 1) T(s, "The counter still says \"full\": each client read 99 and wrote 100 (lost update), so the overbooking is hidden", { x: x + 0.2, y: 3.65, w: 4.0, h: 0.8, fontSize: 12, italic: true });
  else T(s, `After all tests: ${inv.courses_checked} courses, ${inv.courses_over_capacity} over capacity, ${inv.courses_counter_mismatch} counters wrong`, { x: x + 0.2, y: 3.65, w: 4.0, h: 0.8, fontSize: 12, italic: true });
});

// 6 T4
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("T4: single points of failure, and how to remove them", { placeholder: "title" });
s.addTable([hdr(["Component", "What we saw", "Production fix"]),
  ["Config server (1 member) - tested", "Killed: every read and write via mongos failed, sharding timed out; back 6 s after restart", "3-member config replica set on separate machines"],
  ["mongos (1 router) - tested", "Restarted while config was down: never served again, total outage", "One mongos per app server; drivers list several"],
  ["Courses on rsM", "Main's failover paused all campuses 21 s (T1)", "Shard courses by {campus, _id} into the zones"],
  ["One laptop", "CPU starvation alone caused elections (Deliverable 2)", "Members on separate hosts / campuses"]],
{ ...tblOpts, fontSize: 12, x: 0.5, y: 1.15, w: 9, colW: [2.4, 3.6, 3.0], rowH: 0.55, valign: "middle" });

// 7 Scorecard
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Scorecard against our Deliverable 1 targets", { placeholder: "title" });
const q2p95 = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments").cluster_p95_ms;
const st = (t, c) => ({ text: t, options: { bold: true, color: c } });
s.addTable([hdr(["Target", "Result", "Status"]),
  ["T1 0 acknowledged registrations lost", `0 of ${sum(t1, "acked_registrations")} lost (T1); 0 with majority (T2)`, st("Met", HEX.accent4)],
  ["T2 Write pause ≤ 15 s", `${num(L.find((r) => r.target_shard === "True").longest_pause_s, 1)} s (rsL), ${num(M.find((r) => r.target_shard === "True").longest_pause_s, 1)} s (rsM)`, st("Not met", HEX.accent5)],
  ["T3 Other campuses unaffected", "rsL kill: yes. rsM kill: all paused ~21 s", st("Partly met", HEX.accent2)],
  ["T4 Never overbooked", `0 oversold; ${inv.courses_checked} courses consistent`, st("Met", HEX.accent4)],
  ["T5 Q2 p95 ≤ 70 ms at 16 clients", `${num(q2p95)} ms on one laptop`, st("Not met", HEX.accent5)]],
{ ...tblOpts, fontSize: 13, x: 0.5, y: 1.15, w: 9, colW: [3.3, 4.2, 1.5], rowH: 0.5, valign: "middle" });
T(s, "Correctness targets met; availability and speed targets missed because of placement (courses on Main, one machine).", { x: 0.5, y: 4.4, w: 9, h: 0.5, fontSize: 13, italic: true, color: C.accent1 });

// 8 Lessons
s = pres.addSlide({ masterName: "CONTENT" });
s.addText("Recommendations and lessons", { placeholder: "title" });
card(s, 0.5, 1.15, 4.35, 3.45);
T(s, "Recommendations", { x: 0.7, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true, color: C.accent1, fontFace: "Cambria" });
T(s, bullets(["w:\"majority\" for anything a user is told is done", "Check-and-increment in one conditional atomic update", "Fixed _ids + unique index: every retry is safe", "Shard courses into the campus zones", "3 config servers, a mongos per app server, separate hosts"]),
  { x: 0.7, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });
card(s, 5.15, 1.15, 4.35, 3.45, "E6F3EA");
T(s, "What we learned", { x: 5.35, y: 1.3, w: 4.0, h: 0.35, fontSize: 16, bold: true, color: C.accent1, fontFace: "Cambria" });
T(s, bullets(["Two settings chosen on paper decided correctness, and both held under every failure", "Placement decides availability and speed: that is where we fell short", "Measure each cost on its own: it is what let us explain every surprise"]),
  { x: 5.35, y: 1.75, w: 4.0, h: 2.8, fontSize: 13 });

const out = path.join(REPO, "docs", "Slides_Deliverable3.pptx");
pres.writeFile({ fileName: out }).then(async () => { await applyTheme(out, THEME); console.log("Wrote", out); });
