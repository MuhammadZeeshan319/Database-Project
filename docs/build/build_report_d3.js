// Builds docs/Final_Report_Deliverable3.docx from the test result CSVs.
//   node docs/build/build_report_d3.js <repo>      (needs the `docx` npm package)
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType,
  HeadingLevel, WidthType, ShadingType, BorderStyle, LevelFormat, Footer, PageNumber,
} = require("docx");

const REPO = process.argv[2];
const readCsv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(REPO, "results", f), "utf8").trim().split(/\r?\n/);
  const k = h.split(",");
  return rows.map((r) => Object.fromEntries(r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, k.length)
    .map((v, i) => [k[i], v.replace(/,$/, "").replace(/^"|"$/g, "")])));
};
const t1 = readCsv("t1_results.csv");
const t2 = readCsv("t2_results.csv");
const t3 = readCsv("t3_results.csv");
const t4 = readCsv("t4_results.csv");
const inv = readCsv("invariants_after_tests.csv")[0];
const cmp = readCsv("comparison.csv");
const byOp = readCsv("comparison_by_op.csv");

const FONT = "Times New Roman", BLACK = "000000";
const border = { style: BorderStyle.SINGLE, size: 4, color: BLACK };
const borders = { top: border, bottom: border, left: border, right: border };
const run = (t, o = {}) => new TextRun({ text: t, font: FONT, size: 24, color: BLACK, ...o });
const rich = (s, o = {}) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((p) =>
  p.startsWith("**") ? run(p.slice(2, -2), { ...o, bold: true }) : p.startsWith("`") ? run(p.slice(1, -1), o) : run(p, o));
const P = (s, o = {}) => new Paragraph({ children: rich(s), alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 240 }, ...o });
const B = (s) => new Paragraph({ children: rich(s), alignment: AlignmentType.JUSTIFIED, numbering: { reference: "b", level: 0 }, spacing: { after: 30, line: 240 } });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const caption = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [run(t, { italics: true, size: 22 })] });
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
const f = (v, d = 1) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const C18 = (t, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: o.after ?? 120 }, children: [run(t, { size: 36, bold: o.bold })] });
const cover = [
  new Paragraph({ spacing: { before: 2400 }, children: [] }),
  C18("Riphah International University", { bold: true, after: 240 }),
  C18("Advanced Database Systems Project", { after: 600 }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [run("Riphah Distributed Database", { size: 40, bold: true })] }),
  C18("Deliverable 3: Break It & Prove It", { after: 120 }),
  C18("Final Report · Week 16", { after: 900 }),
  C18("Group Members", { bold: true, after: 200 }),
  C18("Muhammad Zeeshan (56038)"), C18("Farhan Ahmed (56193)"), C18("Subhan Ahmed (55572)", { after: 900 }),
  C18("Repository", { bold: true, after: 120 }),
  C18("https://github.com/MuhammadZeeshan319/Database-Project"),
];

const L = t1.filter((r) => r.run.startsWith("t1_rsL")), M = t1.filter((r) => r.run.startsWith("t1_rsM"));
const tgt = (rows) => rows.find((r) => r.target_shard === "True");
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k]), 0);
const w1 = t2.find((r) => r.write_concern === "w:1"), wm = t2.find((r) => r.write_concern === "w:majority");
const safe = t3.find((r) => r.mode === "safe"), unsafe = t3.find((r) => r.mode === "unsafe");
const ph = (p) => t4.find((r) => r.phase === p);
const c16 = cmp.find((r) => r.clients === "16");
const q2p95 = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments").cluster_p95_ms;
const regp95 = byOp.find((r) => r.clients === "16" && r.operation === "register").cluster_p95_ms;
const t1row = (r) => [r.campus === "M" ? "Main" : r.campus === "L" ? "Lahore" : "Faisalabad",
  r.target_shard === "True" ? "**killed shard**" : "other shard", r.acked, r.acked_registrations, r.stored_of_acked, r.lost, r.errors, `${f(r.longest_pause_s)} s`];

const body = [
  H1("1. What we tested"),
  P("We ran all tests on the Deliverable 2 cluster (three campus shards, each a 3-member replica set, one config server, one `mongos`, all in Docker on one laptop). The only change since Deliverable 2 is the fix we proposed there: all members now have **equal priority**, so a recovered node no longer forces a second election. Every test is a script in `tests/` or `src/`; raw per-operation logs are in `logs/` and summaries in `results/`. The critical operation is course registration: a conditional seat update and the enrollment insert in one transaction with `w:\"majority\", j:true`."),

  H1("2. T1: primary failure under load"),
  P("**Method.** `tests/t1_primary_failure.sh <shard>` finds the shard's current primary itself (`tests/find_primary.sh`), starts `src/t1_writer.py` through `mongos` with one thread per campus (continuous `w:\"majority\"` inserts; every fifth operation is a registration transaction), kills the primary with `docker compose kill` after 30 s, keeps writing for 60 s, restarts the node, and compares every acknowledged write in the client log with what is stored. The pause is the longest gap between two consecutive acknowledgements."),
  table([1300, 1500, 1000, 1150, 1000, 750, 850, 1088], ["Campus", "Shard", "Acked", "of which reg.", "Stored", "Lost", "Errors", "Longest pause"],
    [...L.map(t1row), ...M.map(t1row)], { right: [2, 3, 4, 5, 6, 7] }),
  caption(`Table 1. Killing sL1 (primary of rsL, first three rows) and sM1 (primary of rsM, last three rows). results/t1_results.csv`),
  P(`**Result: no acknowledged write was lost** (${sum(t1, "acked")} acknowledged, all stored). When rsL's primary died, the Lahore thread's in-flight write blocked for ${f(tgt(L).longest_pause_s)} s while sL2 and sL3 elected sL3, then the driver's retryable write completed it, so the client saw **no error at all**; Main and Faisalabad never paused more than ${f(Math.max(...L.filter((r) => r.target_shard === "False").map((r) => +r.longest_pause_s)))} s. Killing rsM's primary paused **every** campus for about 21 s, because every registration takes its seat on the course document, and the courses collection lives on rsM. Three operations returned an error there, and two of those had in fact been committed: the client cannot tell "failed" from "succeeded but the answer was lost". Our safeguard is that every write carries a fixed _id, so a retry becomes a duplicate-key error instead of a second seat.`),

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
    ["T3 Other campuses see 0 errors during a failover", `rsL kill: 0 errors, ≤ ${f(Math.max(...L.filter((r) => r.target_shard === "False").map((r) => +r.longest_pause_s)))} s pause. rsM kill: all campuses paused ~21 s`, "Per-campus rows in Table 1", "**Partly met.** Fails when Main fails, because courses live there"],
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

const doc = new Document({
  creator: "Riphah ADB team", title: "Deliverable 3: Final Report",
  styles: {
    default: { document: { run: { font: FONT, size: 24, color: BLACK } } },
    paragraphStyles: [{ id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
      run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 140, after: 60 }, keepNext: true, outlineLevel: 0 } }],
  },
  numbering: { config: [{ reference: "b", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 360, hanging: 220 } } } }] }] },
  sections: [
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: cover },
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 }, pageNumbers: { start: 1 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
        children: [run("Riphah ADB Project · Deliverable 3 · page ", { size: 20 }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20, color: BLACK })] })] }) },
      children: body },
  ],
});
Packer.toBuffer(doc).then((b) => {
  const out = process.env.OUT || path.join(REPO, "docs", "Final_Report_Deliverable3.docx");
  fs.writeFileSync(out, b);
  console.log("Wrote", out);
});
