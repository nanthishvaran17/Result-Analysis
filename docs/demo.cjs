// Render the README tour with a fresh browser profile and generated example rows.
// Run from the repository root with Playwright, Chromium and ImageMagick installed.
const { chromium } = require("playwright");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const output = path.join(__dirname, "media");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nec-tour-"));
const frames = [];
async function generate() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
  });
  try {
    const app = await browser.newPage({
      viewport: { width: 390, height: 845 },
      reducedMotion: "reduce",
    });
    const slide = await browser.newPage({
      viewport: { width: 880, height: 540 },
    });
    await app.route(/^https?:/, (route) => route.abort());
    await app.goto(
      pathToFileURL(path.resolve(__dirname, "../mobile/assets/index.html"))
        .href,
    );
    const capture = async (headline, body, screen) => {
      const shot = await app.screenshot({ animations: "disabled" });
      if (screen) {
        const file = path.join(tmp, screen + ".png");
        fs.writeFileSync(file, shot);
        execFileSync("convert", [
          file,
          "-strip",
          "+dither",
          "-colors",
          "256",
          path.join(output, screen + ".png"),
        ]);
      }
      const index = frames.length;
      await slide.setContent(`<style>
   body{margin:0;background:linear-gradient(120deg,#edf3ff,#d6e5ff);font-family:Arial,sans-serif;color:#102858}
   section{position:absolute;top:74px;left:54px;width:450px}
   h1{font-size:43px;line-height:1.09;letter-spacing:-1.6px;margin:36px 0 18px}
   p{font-size:23px;line-height:1.38;color:#37547a}
   b{font-size:16px;letter-spacing:2px;color:#2755af}
   img{position:absolute;right:72px;top:18px;height:484px;border-radius:27px;border:9px solid #11264b;box-shadow:0 12px 25px #1028582a}
   footer{position:absolute;bottom:60px;left:54px;display:flex;gap:8px}
   i{width:60px;height:7px;border-radius:4px;background:#beceeb}
   </style><section><b>NEC RESULTS　 /　 0${index + 1} OF 05</b><h1>${headline}</h1><p>${body}</p></section><footer>${[0, 1, 2, 3, 4].map((i) => '<i style="background:' + (i <= index ? "#2257c1" : "#bccfed") + '"></i>').join("")}</footer><img src="data:image/png;base64,${shot.toString("base64")}">`);
      const frame = path.join(tmp, index + ".png");
      await slide.screenshot({ path: frame });
      frames.push(frame);
    };
    await capture(
      "Import a class",
      "Start with an Excel or CSV roster. The app checks dates locally and keeps the register numbers.",
      "welcome",
    );
    const ids = Array.from({ length: 128 }, (_, i) =>
      String(i + 1).padStart(5, "0"),
    );
    await app.evaluate(
      (rows) => ingest(rows),
      [["Register", "DOB"], ...ids.map((id) => [id, "01/01/2005"])],
    );
    await app.fill("#group", "CSE (Cyber Security) · Sem V");
    await app.click("dialog .primary");
    await capture(
      "Match the grades",
      "Load an authorized grade sheet. Only matching register numbers enter the class report.",
    );
    const cols = Array.from({ length: 12 }, (_, j) => "CS" + (j + 101) + ":3");
    await app.evaluate(
      (rows) => ingest(rows),
      [
        ["Register", "Name", ...cols],
        ...ids
          .slice(0, 125)
          .map((id, i) => [
            id,
            "Student " + (i + 1),
            ...cols.map((_, j) =>
              (i + 1) % 7 === 0 && j === 0
                ? "RA"
                : ["A+", "O", "B+", "A"][(i + 1 + j) % 4],
            ),
          ]),
      ],
    );
    await app.click("dialog .primary");
    await capture(
      "Read the pass rate",
      "108 of 125 students passed. Three results are pending, so the pass rate is 86.4%.",
      "dashboard",
    );
    await app.click(".pending");
    await capture(
      "Review missing results",
      "Find the three unmatched register numbers and follow up before sharing the final report.",
    );
    await app.selectOption("#kind", "0");
    await app.click("summary");
    await capture(
      "Prepare the report",
      "Set the heading, page layout and signature labels. Export a PDF or a seven-sheet Excel workbook.",
      "designer",
    );
    execFileSync("convert", [
      "-delay",
      "260",
      "-loop",
      "0",
      ...frames,
      "-strip",
      "+dither",
      "-colors",
      "160",
      "-layers",
      "Optimize",
      path.join(output, "tour.gif"),
    ]);
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
generate().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
