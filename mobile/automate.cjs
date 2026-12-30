// Local file automation. Only the supplied sheets are read.
const { chromium } = require("playwright");
const fs = require("node:fs"),
  path = require("node:path"),
  { pathToFileURL } = require("node:url");
const [grades, out, title, roster] = process.argv.slice(2);
async function main() {
  if (!title || !grades || !out)
    throw Error(
      'Usage: node mobile/automate.cjs grades.xlsx new-folder "Class & exam" [roster.xlsx]',
    );
  if (fs.existsSync(out))
    throw Error(
      "Choose a new output directory to avoid overwriting previous reports.",
    );
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
  });
  try {
    const p = await browser.newPage({ reducedMotion: "reduce" });
    p.setDefaultTimeout(15000);
    let failure;
    p.on("dialog", async (d) => {
      failure = d.message();
      await d.dismiss();
    });
    p.on("pageerror", (err) => (failure = err.message));
    const ensure = () => {
      if (failure) throw Error(failure);
    };
    await p.route(/^https?:/, (route) => route.abort());
    await p.goto(
      pathToFileURL(path.join(__dirname, "assets", "index.html")).href,
    );
    async function load(file) {
      if (fs.statSync(file).size > 3000000)
        throw Error("Input file exceeds 3 MB.");
      await p.evaluate(
        async (base64) =>
          await importBytes(
            Uint8Array.from(atob(base64), (x) => x.charCodeAt(0)),
          ),
        fs.readFileSync(file).toString("base64"),
      );
      ensure();
    }
    async function submit() {
      await p.locator("dialog form button.primary").click();
      ensure();
    }
    if (roster) {
      await load(roster);
      if (!(await p.locator("#group").count()))
        throw Error("Expected Register and DOB in the roster.");
      await p.fill("#group", title);
      await submit();
    }
    await load(grades);
    if (roster) {
      if ((await p.locator("#dest option[value=match]").count()) !== 1)
        throw Error("No matching register numbers.");
      await p.selectOption("#dest", "match");
    } else await p.fill("#title", title);
    await submit();
    const summary = await p.evaluate(() => ({
      results: current().rows.length,
      pending: missing(current()).length,
    }));
    if (!summary.results) throw Error("The sheet contains no grades.");
    fs.mkdirSync(out, { mode: 0o700 });
    await p.evaluate(() => go(2));
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p.evaluate(() => fullBook()),
    ]);
    await download.saveAs(path.join(out, "NEC-results.xlsx"));
    for (let k of [0, 1, 2, 3, 5, 6]) {
      await p.evaluate((i) => {
        kind = i;
        prefs.wide = i === 0 || i === 5 ? 1 : 0;
        prefs.details = i === 0;
        go(2);
      }, k);
      ensure();
      await p.pdf({
        path: path.join(
          out,
          ["class", "rank", "follow-up", "subjects", "", "grades", "pending"][
            k
          ] + ".pdf",
        ),
        preferCSSPageSize: true,
        printBackground: true,
      });
    }
    console.log("Reports saved.", summary);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
