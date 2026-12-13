// Builds docs/Design_Document_Deliverable1.docx from the results CSVs.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, AlignmentType,
  HeadingLevel, WidthType, ShadingType, BorderStyle, LevelFormat, Footer, PageNumber,
} = require("docx");

const REPO = process.argv[2];
const NOTES = JSON.parse(fs.readFileSync(path.join(__dirname, "doc_notes.json"), "utf8"));
const readCsv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(REPO, "results", f), "utf8").trim().split(/\r?\n/);
  const k = h.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").map((v, i) => [k[i], v])));
};
const summary = readCsv("baseline.csv");
const byOp = readCsv("baseline_by_op.csv");

const FONT = "Times New Roman";
const BLACK = "000000";
const W = 9638; // A4 text width at 2 cm margins (DXA)
const border = { style: BorderStyle.SINGLE, size: 4, color: BLACK };
const borders = { top: border, bottom: border, left: border, right: border };

const run = (t, o = {}) => new TextRun({ text: t, font: FONT, size: 24, color: BLACK, ...o });
// "**bold** normal" mini-markup
const rich = (s, o = {}) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((p) =>
  p.startsWith("**") ? run(p.slice(2, -2), { ...o, bold: true })
    : p.startsWith("`") ? new TextRun({ text: p.slice(1, -1), font: FONT, size: 24, color: BLACK, ...o })
      : run(p, o));
const P = (s, o = {}) => new Paragraph({ children: rich(s), spacing: { after: 100, line: 252 }, ...o });
const J = AlignmentType.JUSTIFIED;
const B = (s) => new Paragraph({ children: rich(s), numbering: { reference: "b", level: 0 }, spacing: { after: 50, line: 259 } });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const caption = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 140 },
  children: [run(t, { italics: true })] });

function table(widths, header, rows, opts = {}) {
  const cell = (txt, i, head, shade) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA },
    shading: head ? { fill: "D9D9D9", type: ShadingType.CLEAR, color: "auto" }
      : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: [new Paragraph({
      alignment: (opts.right || []).includes(i) && !head ? AlignmentType.RIGHT : AlignmentType.LEFT,
      children: rich(String(txt), { bold: head || undefined }),
    })],
  });
  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: header.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r, ri) => new TableRow({ cantSplit: true,
        children: r.map((c, i) => cell(c, i, false, (opts.highlight || []).includes(ri))) }))],
  });
}
const img = (file, w, h) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 },
  children: [new ImageRun({ type: "png", data: fs.readFileSync(path.join(REPO, file)), transformation: { width: w, height: h } })] });
const gap = () => new Paragraph({ spacing: { after: 60 }, children: [] });

const fmt = (v, d = 1) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const reg16 = byOp.find((r) => r.clients === "16" && r.operation === "register");
const read16 = byOp.find((r) => r.clients === "16" && r.operation === "read_enrollments");

const C18 = (t, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: o.after ?? 120 },
  children: [run(t, { size: 36, bold: o.bold })] });
function cover() {
  return [
    new Paragraph({ spacing: { before: 2400 }, children: [] }),
    C18("Riphah International University", { bold: true, after: 240 }),
    C18("Advanced Database Systems Project", { after: 600 }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: [run("Riphah Distributed Database", { size: 40, bold: true })] }),
    C18("Deliverable 1: Design and Baseline", { after: 120 }),
    C18("Week 14", { after: 900 }),
    C18("Group Members", { bold: true, after: 200 }),
    C18("Muhammad Zeeshan (56038)"),
    C18("Farhan Ahmed (56193)"),
    C18("Subhan Ahmed (55572)", { after: 900 }),
    C18("Repository", { bold: true, after: 120 }),
    C18(NOTES.repo),
  ];
}

const children = [
  H1("1. Scenario and workload"),
  P("Riphah keeps all academic data on one server at the Main campus. In registration week that server is overloaded and Lahore and Faisalabad wait on wide-area round trips for every request. The data is 30,000 students (Main 15,000, Lahore 9,000, Faisalabad 6,000), 240,000 enrollment records, 900 courses and 600 faculty members. Most traffic is a student opening their own enrollments and grades (Q2, about 5,000 a day), then the faculty directory (Q4, about 2,000 a day) and class rosters (Q3, about 300 a day)."),
  P("**Critical operation: course registration.** A student takes one seat in a course offering and the enrollment is recorded. Both must happen or neither: a seat without an enrollment wastes capacity, and an enrollment without a seat overbooks the class. Once the student is told \"registered\", the record must never be lost."),
  table([3500, 900, 5238], ["Operation (MongoDB call)", "Share", "Why this share"], [
    ["Q2: a student's enrollments, by key  `find({campus, sid})`", "65%", "Q2 is about 5,000 of 7,300 daily requests (68%). It is the query the design must make fast."],
    ["Q4: directory or catalog lookup, by key  `find_one({_id})`", "10%", "About 2,000 a day, but small and read-mostly, so it is a lighter share of the load."],
    ["Registration request (insert, `w:1`)", "15%", "Registration week adds add/drop requests that a normal day does not have; this is the bulk write path."],
    ["**Critical: register** (transaction, `w:\"majority\"`)", "10%", "Seat check plus enrollment insert. Kept at 10% so its cost is visible without dominating."],
  ], { right: [1] }),
  P("We model **registration week** because that is when the current server fails. Q1, Q3, Q5 and Q6 each run 300 times a day or fewer, so they are left out of the timed mix. Each client runs the mix in a closed loop with no think time, which gives the maximum load the system can absorb.", { spacing: { before: 100, after: 100, line: 264 } }),

  H1("2. Data model and baseline environment"),
  table([2000, 1200, 6438], ["Collection", "Documents", "Fields and notes"], [
    ["students", "30,000", "`_id` (SID), campus, name, program, cgpa, status, email"],
    ["enrollments", "240,000", "sid, **campus**, cid, semester, grade. campus is copied from the student so an enrollment shares its student's shard key (the MongoDB form of our derived fragmentation ENROLL ⋉ STUDENT)."],
    ["courses", "900", "`_id` (CID), campus, title, credits, capacity (100), enrolled: the seat counter"],
    ["faculty_public / faculty_payroll", "600 + 600", "The vertical fragments from our design report: directory fields versus salary and bank account (synthetic)."],
    ["requests", "0 at start", "Registration requests written by the workload"],
  ], { right: [1] }),
  P("**Total 272,100 documents** from `src/generate.py` (seed 42: the same data on every run). Indexes: `{campus:1, sid:1}` on enrollments (the planned shard key), a unique `{sid, cid, semester}` that also makes a retried registration safe, and `{cid, semester}` for rosters.", { spacing: { before: 100, after: 100, line: 264 } }),
  P("**Environment.** `docker compose up -d` starts one `mongo:7.0` container limited to 2 CPUs and 2 GB (WiredTiger cache 1 GB). It runs as a **one-member replica set** so the critical operation can use a transaction and `w:\"majority\"`: the same code will run unchanged on the cluster. A separate `tools` container (Python 3.12, pymongo 4.10, its own 2 CPUs) runs the generator and the load script. The README gives the four commands that rebuild everything from a clean clone."),

  H1("3. Baseline benchmark"),
  P(`**Method.** Each client is a separate process with its own connection. For 1, 4, 8 and 16 clients we run a 10 s warm-up (not measured) and then 60 s measured. Before every run the database is reset (benchmark writes deleted, seat counters set to 0). The whole sweep is repeated 3 times, interleaved, and the table shows the mean of the repeats. Latency is timed per operation on the client; p95 is taken over every operation in a run. Container CPU was sampled every 5 s. Hardware: ${NOTES.hardware}.`),
  table([1300, 2338, 2000, 2000, 2000], ["Clients", "Throughput (ops/s) ± sd", "Avg latency (ms)", "p95 latency (ms)", "p99 latency (ms)"],
    summary.map((r) => [r.clients, `${fmt(r.throughput_ops_s)} ± ${fmt(r.throughput_stdev)}`, fmt(r.avg_latency_ms, 2), fmt(r.p95_latency_ms, 2), fmt(r.p99_latency_ms, 2)]),
    { right: [0, 1, 2, 3, 4] }),
  caption("Table 1. Baseline results (results/baseline.csv). Errors across all runs: " + summary.reduce((a, r) => a + Number(r.errors), 0) + "."),
  img("results/baseline_chart.png", 600, 229),
  caption("Figure 1. Baseline throughput and latency against the number of concurrent clients."),
  P(`**Critical operation versus reads (16 clients):** registration averages ${fmt(reg16.avg_latency_ms, 1)} ms (p95 ${fmt(reg16.p95_latency_ms, 1)} ms) against ${fmt(read16.avg_latency_ms, 1)} ms (p95 ${fmt(read16.p95_latency_ms, 1)} ms) for a Q2 read, because it is a transaction with two writes and waits for the journal (\`j:true\`).`),
  ...NOTES.bottleneck.map((t) => P(t)),

  H1("4. Targets (fixed before building)"),
  table([1900, 7738], ["Target", "Value and justification"], NOTES.targets),
  gap(),

  H1("5. Distributed design"),
  img("docs/design_diagram.png", 540, 304),
  caption("Figure 2. Planned cluster: three zone-sharded shards (one per campus), each a three-member replica set."),
  P("**Topology.** Three shards, one per campus. Each is a 3-member replica set (primary plus two secondaries), so a majority of 2 survives the loss of any one node. A 3-member config server replica set stores the chunk map, and `mongos` routes queries. In production each shard would sit at its campus; in our Compose file all 13 containers run on one host."),
  P("**Shard key: {campus: 1, sid: 1}** for students (`{campus:1, _id:1}`), enrollments and requests, with **zone sharding**: zone M = range [{campus:\"M\", sid:MinKey}, {campus:\"M\", sid:MaxKey}) is pinned to shard M, and the same for L and F. Reasons:"),
  B("It is our report's horizontal fragmentation by campus, and the derived fragmentation of ENROLL: a student and all of that student's enrollments sit on one shard."),
  B("Q2 (65% of the load) always carries campus and sid, so `mongos` sends it to **one shard** and one index range."),
  B("campus alone has only 3 values, which would give 3 chunks that can never split. Adding sid gives high cardinality, so chunks inside a zone can still split and balance."),
  B("Writes are spread over three primaries in proportion to campus size (50/30/20) instead of one primary. Weak point: Main carries half the data and load. Because the key starts with campus, a second Main shard can be added to zone M later."),
  P("**Rejected alternative: {cid: 1} (enrollments by course).** It would make Q3 rosters single-shard, but Q3 is 300 a day against 5,000 for Q2. With 20% of courses taken at other campuses, almost every student has enrollments on two or three shards, so Q2 would become a scatter-gather query. This is the trade-off our report made when it fragmented ENROLL by student. We also rejected **hashed {sid}**: it spreads data evenly, but it cannot keep a campus's data on that campus's shard, and Q1 would scatter to all shards.", { spacing: { before: 60, after: 100, line: 264 } }),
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

const doc = new Document({
  creator: "Riphah ADB team", title: "Deliverable 1: Design and Baseline",
  styles: {
    default: { document: { run: { font: FONT, size: 24, color: BLACK } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 120, after: 60 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [{ reference: "b", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 400, hanging: 240 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    children: cover(),
  }, {
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 }, pageNumbers: { start: 1 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
      children: [run("Riphah ADB Project · Deliverable 1 · page ", { size: 20 }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20, color: BLACK })] })] }) },
    children,
  }],
});
Packer.toBuffer(doc).then((b) => {
  const out = process.env.OUT || path.join(REPO, "docs", "Design_Document_Deliverable1.docx");
  fs.writeFileSync(out, b);
  console.log("Wrote", out);
});
