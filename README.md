<p align="center">
  <img src="docs/media/cover.svg" width="100%" alt="NEC Results 2.0 — Nandha Engineering College. Android, web and command-line result analysis." />
</p>

<p align="center">
  <a href="#quick-start"><b>Quick start</b></a>　·　
  <a href="#app-tour"><b>App tour</b></a>　·　
  <a href="#report-gallery"><b>Reports</b></a>　·　
  <a href="#batch-automation"><b>Automation</b></a>　·　
  <a href="#developer-guide"><b>Developer guide</b></a>
</p>

**NEC Results** turns a class grade sheet into subject summaries, rank lists and printable student cards. Faculty can work offline on Android, use Report Studio in the web dashboard or generate a complete set of class reports from the command line.

> **Independent academic project by [Nanthish S](https://github.com/nanthishvaran17)** · Nandha Engineering College, Erode  
> Use these reports for internal review. Confirm grades with the examination office before circulation.

## Quick start

| Download a blank Excel template | What to enter |
| --- | --- |
| [**Class roster ↓**](docs/templates/NEC-register.xlsx?raw=true) | Register number and DOB in `DD/MM/YYYY` format. Optional for a complete grade sheet. |
| [**Grade sheet ↓**](docs/templates/NEC-grades.xlsx?raw=true) | Register number, name and authorized grades. Replace the example subject codes and credits with your own. |

1. **Import the roster.** Choose **Import Excel or CSV**, name the class and select **Import grades later**. You can also match against a class already on the device.
2. **Add the results.** With the roster active, import the grade sheet. Check the match count before updating. On the web, **Result Analysis → Android CSV** exports the loaded matrix.
3. **Review and export.** Open **Pending results** to check missing entries. Under **Reports → Customize layout**, choose the title, signature labels and A4 orientation. Select **Excel · 7 sheets** or **Save PDF / Print**.

The Android app validates dates locally and discards them. **A roster alone produces a pending list.** Grades come from a supplied result sheet or an existing class. The offline workflow does not sign in to the college portal.

## App tour

![Five-step demonstration of importing a roster, matching grades, reading the dashboard, reviewing pending records and preparing a report](docs/media/tour.gif)

<details>
<summary><b>Open the three full-size mobile screens</b></summary>

| Import a class | Review performance | Customize a report |
| :---: | :---: | :---: |
| [![Import screen](docs/media/welcome.png)](docs/media/welcome.png) | [![Class dashboard](docs/media/dashboard.png)](docs/media/dashboard.png) | [![Report designer](docs/media/designer.png)](docs/media/designer.png) |

Tap a subject to inspect its grade distribution. Open **Students** to search by name or register number, correct a grade or prepare an individual card.

</details>

## How matching works

![A roster of 128 and a sheet of 125 results are matched by register number. The 125 matches produce reports and three unmatched registers go to review.](docs/media/flow.svg)

In this synthetic example, **108 of 125 students with results passed**, giving a pass rate of **86.4%**. The three pending records stay out of the denominator. Importing a corrected sheet updates matching records and keeps previous grades for students omitted from that import.

<details>
<summary><b>Input examples, validation and grading rules</b></summary>

Use UTF-8 CSV or a standard XLSX file. Put headers in row 1 of the first worksheet. Format register numbers as text to preserve leading zeros. Paste formulas as values.

**Roster**

| Register | DOB |
| --- | --- |
| DEMO001 | 01/01/2005 |

**Grades** · Each subject header follows `CODE:credits`.

| Register | Name | CS101:4 | MA101:3 |
| --- | --- | --- | --- |
| DEMO001 | Example Student | A+ | O |

The example SGPA is **9.43** from (4 × 9 + 3 × 10) ÷ 7. SGPA uses all registered credits. O, A+, A, B+, B and C score 10 through 5. RA, SA, W and AB score zero. A single W with otherwise passing grades is withheld. Other zero-point outcomes fail. Passing students rank by descending SGPA, with register number as the tie-breaker. Verify local regulations before use.

- Each class supports 3,000 students and 20 subjects with 1–30 whole credits each.
- The input limit is 3 MB per file. Saved classes together must fit within 2.9 MB.
- Correct duplicate registers, invalid dates and missing grades before importing. Use an updated Android System WebView for compressed Excel workbooks.

</details>

## Report gallery

Select either preview to inspect the first printed page. Both use the same synthetic class as the demo.

| Excel workbook · Class results | A4 PDF · Subject grades |
| :---: | :---: |
| [![Excel print preview with subject grades and color-coded status](docs/media/excel.png)](docs/media/excel.png) | [![Landscape PDF preview with register numbers, names and grades](docs/media/class.png)](docs/media/class.png) |

| Faculty task | Where to look |
| --- | --- |
| Review the class | **Class results** and **Summary** show grades, SGPA and outcome counts. |
| Plan follow-up | **Rank list**, **Follow up** and **Pending** separate passing, unsuccessful and missing results. |
| Compare courses | **Subjects** and **Grade distribution** show pass percentages and grade counts. |
| Meet a student | **Student card** shows one student's subjects, credits, grades and points. |

Wide PDF tables split into column groups with repeated student identifiers. Use the layout controls to hide names, adjust the color scheme or change signature labels.

## Batch automation

Run the [local report script](mobile/automate.cjs) from the repository root with Node.js, Playwright and Chromium. Choose a **new output folder**. Omit the last argument when processing a grade sheet without a roster.

```bash
npm install --no-save playwright
npx playwright install chromium
node mobile/automate.cjs grades.xlsx reports "CSE Cyber Security · Semester V" roster.xlsx
```

| Generated in `reports/` | Contents |
| --- | --- |
| `NEC-results.xlsx` | Seven worksheets with frozen headings and A4 print settings |
| `class.pdf` · `rank.pdf` · `follow-up.pdf` | Class grades, ranks and subjects needing attention |
| `subjects.pdf` · `grades.pdf` · `pending.pdf` | Course performance, grade distribution and missing results |

The script reads local files and blocks HTTP requests. Set `CHROMIUM` to the path of an installed Chromium executable if needed. Individual grade cards are available in the app.

## Developer guide

[Android app](mobile/) · [React dashboard](frontend/) · [FastAPI backend](backend/) · [Mobile checks](mobile/test.cjs) · [Demo generator](docs/demo.cjs)

<details>
<summary><b>Build and sign the Android app</b></summary>

Use Bash, a JDK, Android SDK platform 35 and Build Tools 35.0.0. Set `ANDROID_HOME` and `KEYSTORE` to absolute paths. Supply `KS_PASS` through the environment for a private single-key keystore with matching store and key passwords. Keep the signing key private and preserve it for upgrades.

```bash
bash mobile/build.sh
CHROMIUM=/usr/bin/chromium node mobile/test.cjs
```

The build script compiles the Java activity, packages the local WebView assets, aligns the APK and verifies its signature. Android 8+ · Package `in.nanthish.results` · Version code `200`.

**Data handling** · The Android app requests no Internet permission. Save a JSON backup before uninstalling or changing keys. Restoring appends copies of classes. Keep unencrypted exports private.

</details>

<details>
<summary><b>Run the web dashboard and API</b></summary>

Use Python 3.12 and a recent Node.js version. Set `NEC_ADMIN_PASSWORD` before the first startup on a fresh database. The optional `NEC_EXAM_OFFICER_PASSWORD` and `NEC_FACULTY_VIEWER_PASSWORD` provision two additional users. Use distinct passwords of 12–72 bytes. Existing accounts remain unchanged. Rotate old demo credentials and configure a private, persistent `SECRET_KEY` before deployment.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal run `cd frontend`, `npm ci` and `npm run dev`. Run `npm run build` for static output. Restart the backend to serve the built dashboard. The development dashboard proxies API requests to port 8000.

**Automation Center** loads Report Studio for staff. Imports stay in the browser tab, separate from the server database. Export before closing the tab. Server batch printing uses stored subject records. Missing grades produce failed job entries. Review older demo records, account permissions and legacy routes before any deployment.

</details>

<details>
<summary><b>Run isolated backend tests</b></summary>

From `backend`, use a disposable database and private working directory. Set `NEC_ADMIN_PASSWORD` first. Keep fixtures disabled when working with real records.

```bash
export DATABASE_URL="sqlite:///$(mktemp -d)/test.db"
export NEC_DEMO_FIXTURES=1
python -m app.seed
python -m pytest -q
unset NEC_DEMO_FIXTURES DATABASE_URL
```

</details>

<details>
<summary><b>Regenerate the animated tour and mobile screenshots</b></summary>

Install Playwright and Chromium as shown above, plus ImageMagick with the `convert` command. Run from the repository root.

```bash
node docs/demo.cjs
```

The script opens a fresh browser profile, generates synthetic rows, runs the import and matching screens, then rebuilds the GIF and three screenshots in `docs/media/`. It does not need student files or a running API.

</details>

## Verification

| Check | V2.0 result |
| --- | --- |
| Backend | 27 tests passed in isolated SQLite testing |
| Dashboard | Production build passed and 12 sample records transferred through CSV |
| Mobile interface | Browser checks at 320, 360, 412 and 768 px widths |
| Report output | Seven worksheets reopened. All 125 matching registers appeared in both column groups across ten A4 pages. |
| Android package | APK signatures verified. Physical installation, print service and file providers still need device testing. |

<p align="center"><a href="#quick-start">Back to quick start ↑</a></p>
