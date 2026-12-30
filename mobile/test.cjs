const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 360, height: 800 } });
    p.setDefaultTimeout(3000);
    let errors = [],
      messages = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e);
    });
    p.on("dialog", async (d) => {
      messages.push(d.message());
      await d.accept();
    });
    await p.goto("file://" + __dirname + "/assets/index.html");
    const click = (t) =>
      p.getByRole("button", { name: t, exact: true }).first().click();
    await click("＋ New class");
    await p.fill("#title", "CSE · Semester V");
    await p.fill(".col input:first-child", "CS1");
    await click("Save class");
    await click("＋ Add student");
    await p.fill("#reg", "001");
    await p.fill("#name", "Example");
    await p.selectOption("#g0", "A+");
    await click("Save");
    await p.reload();
    assert.match(await p.innerText("main"), /100%/);
    await p.click(".item");
    await p.selectOption("#g0", "RA");
    await click("Save");
    assert.match(await p.innerText("main"), /FAIL/);
    await p.click(".item");
    await click("Delete");
    assert.equal(await p.locator(".item").count(), 0);
    const csv =
      'Register,Name,CS1:4,CS2:4,CS3:3\r\n001,"Student, One",O,A+,A\r\n002,Two,B+,RA,B\r\n003,Three,W,O,O';
    await p.evaluate((s) => receive(s), csv);
    await click("Import class");
    await p.evaluate((s) => receive(s), csv + "\n001,Dup,O,O,O");
    await p.evaluate((s) => receive(s), csv + "\n005,Invalid,X,O,O");
    assert(
      messages.some((m) => m.includes("Duplicate")) &&
        messages.some((m) => m.includes("Invalid")),
    );
    assert.deepEqual(
      await p.evaluate(() =>
        analyze(current()).rows.map((r) => [r.gpa, r.status]),
      ),
      [
        ["9.09", "PASS"],
        ["4.18", "FAIL"],
        ["6.36", "WITHHELD"],
      ],
    );
    await p.evaluate(() => {
      window.Phone = { save: (name, raw) => (window.payload = raw) };
      exportClass();
      check(
        JSON.stringify(parseCSV(payload.trim()).rows) ===
          JSON.stringify(current().rows),
        "roundtrip",
      );
      backup();
      receive(payload);
      check(data.sets.length === 4, "restore");
    });
    for (let width of [320, 360, 412, 768]) {
      await p.setViewportSize({ width, height: 800 });
      for (let t = 0; t < 4; t++) {
        await p.evaluate((t) => go(t), t);
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "overflow " + width + " " + t,
        );
        if (t === 0 && width === 360 && process.env.QA)
          await p.screenshot({ path: "overview.png", animations: "disabled" });
      }
    }
    await click("Reports");
    for (let i = 0; i < 5; i++) {
      await p.selectOption("#kind", String(i));
      assert.equal(await p.locator("tbody tr:not(.signatures)").count(), [3, 1, 2, 3, 3][i]);
      await p.evaluate(() => reportCSV());
      assert((await p.evaluate(() => payload)).includes(","));
      if (process.env.QA)
        await p.pdf({ path: "report" + i + ".pdf", preferCSSPageSize: true });
    }
    await p.click("summary");
    await p.fill("#inst", "Example College");
    await p.selectOption("#wide", "1");
    await p.uncheck("#names");
    assert(!(await p.innerText("#paper")).includes("Student, One"));
    assert((await p.textContent("#paper")).includes("Example College"));
    if (process.env.QA)
      await p.pdf({ path: "wide.pdf", preferCSSPageSize: true });
    assert.deepEqual(errors, []);
    console.log(
      "PASS: create, edit, delete, persistence, CSV validation/roundtrip, backup, analytics, 4 widths, 5 report formats, customization",
    );
  } finally {
    await browser.close();
  }
})();
