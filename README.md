# NEC Results 2.0

**Nandha Engineering College · Result Analysis**  
Independent academic project by Nanthish S · Android 8+ · React / FastAPI · Offline Excel and A4 reports

A faculty member can load a class register, match it to a grade sheet, review missing results and print a report. The same report tools run on Android, in the web dashboard and from the command line. Reports are for internal review. Confirm marks against the examination office record before circulation.

[Android source](mobile/) · [Report automation](mobile/automate.cjs) · [Web dashboard](frontend/) · [API](backend/) · [Checks](mobile/test.cjs)

## First use

1. Open **Data → Roster XLSX** to save a two-column template. Enter register numbers as text and dates as DD/MM/YYYY. The app validates dates locally and discards them.
2. Select **Import Excel or CSV**. Give the class a name and choose a previously imported class as the result source, or select **Import grades later**. A register alone produces a pending list.
3. For a new result source, use **Data → Grades XLSX**. Enter authorized grades or export **Result Analysis → Android CSV** from the web dashboard. Import the file while the roster is active. Review the match count before applying.
4. Open **Students** to search, filter or correct a record. Tap a subject on the dashboard to view its grade distribution.
5. Open **Reports → Customize layout**. Change the heading, institution, color scheme, orientation, name visibility, subject columns and signature labels. Use **Save PDF / Print** to choose the Android PDF destination.

### Input formats

Use a standard .xlsx workbook with data on the first sheet or a UTF-8 CSV. Put the headings on row 1. Paste formulas as values and preserve leading zeros. Use one column per subject with its integer credit weight following the colon.

| Register | DOB |
| --- | --- |
| DEMO001 | 01/01/2005 |

| Register | Name | CS101:4 | MA101:3 |
| --- | --- | --- | --- |
| DEMO001 | Example Student | A+ | O |

The roster is optional. A grade sheet can start a class on its own. Matching uses the register number. A new import into a roster updates matching grades and retains existing grades for unmatched students. The student count on the dashboard covers results received. Pending registers are excluded from the pass-rate denominator. The app never submits dates of birth to a portal.

Files can contain up to 3,000 students and 20 subjects with 1–30 credits each. Imports are capped at 3 MB. Saved classes together must fit within 2.9 MB. Use an updated Android System WebView for compressed Excel files. CSV also works without Excel decompression.

## Reports

| Output | Contents |
| --- | --- |
| Full Excel workbook | Class results, Summary, Rank list, Follow up, Subjects, Grade distribution and Pending |
| Individual exports | Selected report as Excel, CSV or print-ready PDF, including individual student cards |
| Print layout | A4 portrait or landscape, repeating table headings and split column groups for wide results |
| Reusable data | Class CSV for editing and JSON backup for restoring all classes |

SGPA equals the sum of credits multiplied by grade points divided by total registered credits. O, A+, A, B+, B and C score 10, 9, 8, 7, 6 and 5. RA, SA, W and AB score zero. A single W with otherwise passing grades is withheld. Other zero-point outcomes fail. Ranks include passing students, sorted by SGPA and then register number within the class. Verify the applicable regulations before using these rules.

## Generate reports from the command line

Use Node.js with Playwright and Chromium. Run from the repository root. The output directory must be new. Omit the last argument to process the entire result sheet.

```bash
npm install --no-save playwright
npx playwright install chromium
node mobile/automate.cjs grades.xlsx reports "CSE Cyber Security · Semester V" roster.xlsx
```

This writes the seven-sheet workbook and six class-level PDFs. Use the app for individual grade cards. The script reads local files and blocks HTTP requests. Set CHROMIUM to an installed Chromium executable when needed.

## Build Android

Use Bash, a JDK, Android SDK platform 35 and Build Tools 35.0.0. Set ANDROID_HOME and KEYSTORE to absolute paths. Provide KS_PASS through the environment for a private single-key keystore with matching store and key passwords. Preserve the key for future updates.

```bash
bash mobile/build.sh
CHROMIUM=/usr/bin/chromium node mobile/test.cjs
```

The build script compiles the Java activity, packages local assets, aligns the APK and verifies its signature. Package ID is in.nanthish.results, version code 200. The Android app uses local WebView storage, Android document pickers and the system print service. It requests no network permission. Before uninstalling or changing keys, save a JSON backup. Restoring appends classes. Exports contain unencrypted records. Keep them in a private location.

## Run the web dashboard locally

Use Python 3.12 and a recent Node.js version. Create a virtual environment inside backend and install requirements. On a fresh database set NEC_ADMIN_PASSWORD in the environment before first startup. The optional NEC_EXAM_OFFICER_PASSWORD and NEC_FACULTY_VIEWER_PASSWORD provision additional users on that first run. Use distinct passwords of 12–72 bytes. Existing database accounts are unchanged. Rotate any old demo credentials before use. Configure a private, persistent SECRET_KEY for deployment.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal run `cd frontend`, `npm ci` and `npm run dev`. Run `npm run build` for static output. Restart the backend after building to serve the distribution. The development dashboard proxies API requests to port 8000.

The Automation Center loads Report Studio for staff. Its imports stay in the browser tab, separate from the server database. Export before closing the tab. Server batch printing uses stored subject records. A missing record produces a failed job entry with no generated marks. Review any records created by older demo builds before relying on them. Legacy server routes are outside the offline workflow. Restrict network access and review account roles before deploying.

### Isolated backend tests

Use a disposable empty database and private working directory. Fixtures must remain disabled for real records. With NEC_ADMIN_PASSWORD set, run these commands from backend.

```bash
export DATABASE_URL="sqlite:///$(mktemp -d)/test.db"
export NEC_DEMO_FIXTURES=1
python -m app.seed
python -m pytest -q
unset NEC_DEMO_FIXTURES DATABASE_URL
```

## Verification scope

The 128-register test cohort matched 125 results and left 3 pending. The full workbook reopened with seven sheets. The 12-subject landscape report retained all 125 registers in each of its two column groups across ten pages. Browser checks cover editing, validation, backup, reports and 320, 360, 412 and 768 px widths. APK signature checks and browser tests do not cover physical-device installation, system printing or Android file-provider behavior.
