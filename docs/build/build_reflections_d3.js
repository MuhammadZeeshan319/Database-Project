// Builds docs/Individual_Reflections_Deliverable3.docx: one half-page section per member to fill in.
const fs = require("fs");
const path = require("path");
const { Document, Packer, Paragraph, TextRun, AlignmentType, HeadingLevel, PageBreak } = require("docx");

const REPO = process.argv[2];
const FONT = "Times New Roman", BLACK = "000000";
const run = (t, o = {}) => new TextRun({ text: t, font: FONT, size: 24, color: BLACK, ...o });
const P = (t, o = {}) => new Paragraph({ children: [run(t, o)], alignment: AlignmentType.JUSTIFIED, spacing: { after: 120, line: 264 } });
const H = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const members = ["Muhammad Zeeshan (56038)", "Farhan Ahmed (56193)", "Subhan Ahmed (55572)"];

const children = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [run("Riphah Distributed Database", { size: 40, bold: true })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 360 }, children: [run("Deliverable 3: Individual Reflections", { size: 36 })] }),
];
members.forEach((m, i) => {
  children.push(
    H(m),
    P("What I contributed", { bold: true }),
    P("[Write in your own words, 4-6 sentences: which parts you did yourself, e.g. design sections, the data generator, the cluster Compose file and init script, the benchmark runs, a failure test (T1 primary kill, T2 partition, T3 last-seat race, T4 single points of failure), the reports or slides, or the live demo.]", { italics: true }),
    P("One thing I learned about working in a team or communicating technical ideas", { bold: true }),
    P("[Write in your own words, 3-5 sentences: one concrete moment from the project and what you would do the same or differently next time.]", { italics: true }),
  );
  if (i < members.length - 1) children.push(new Paragraph({ children: [new PageBreak()] }));
});

const doc = new Document({
  styles: {
    default: { document: { run: { font: FONT, size: 24, color: BLACK } } },
    paragraphStyles: [{ id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
      run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 0 } }],
  },
  sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children }],
});
Packer.toBuffer(doc).then((b) => {
  const out = path.join(REPO, "docs", "Individual_Reflections_Deliverable3.docx");
  fs.writeFileSync(out, b);
  console.log("Wrote", out);
});
