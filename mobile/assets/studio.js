"use strict";
const college = "Nandha Engineering College";
function symbol(path) {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}
function splash() {
  return `<svg class="campus" viewBox="0 0 330 100" aria-hidden="true"><circle cx="255" cy="35" r="27" fill="#ffd26b"/><g stroke="#a4c0ff" stroke-width="1.4" fill="#2349a4"><path d="M5 93h320M19 93V46h292v47M16 46h298v-6H16zM19 68h290M19 75h290M103 93V36h124v57M94 36l71-27 71 27zM105 41h120M165 9V0h18l-4 4 4 4h-18"/><circle cx="165" cy="25" r="6"/>${[117, 139, 161, 183, 205].map((x) => `<path d="M${x} 47h8v41h-8z"/>`).join("")}${[28, 47, 66, 85, 236, 255, 274, 293].map((x) => `<path d="M${x} 51h10v11h-10zM${x} 79h10v10h-10z"/>`).join("")}<path d="M97 93h136M90 98h150M4 22h62M27 15h51M274 13h30"/></g></svg>`;
}
function start() {
  main.innerHTML = `<section class="hero welcome"><div class="tag">EXAMINATION RESULTS　/　02</div><h1>Class analysis</h1><p>From the class register to a printable report.</p>${splash()}</section>
 <section><div class="row"><h2>Import a class</h2><span class="badge">Offline</span></div>
 <div class="step"><b>1</b><div>Class register<small>Register number & DOB · optional</small></div></div>
 <div class="step"><b>2</b><div>Result sheet<small>Register, name & subject grades</small></div></div>
 <div class="stack">${btn("Import Excel or CSV", "openFile()", "primary")}${btn("Download templates", "go(3)")}</div></section>
 <div class="grid">${btn("＋ New class", "setup()")}${btn("Restore backup", "openFile()")}</div>`;
}
function dashboard(c, a) {
  const { rows, ranks, subjects, credits } = a,
    t = rows.length,
    rate = pct(ranks.length, t),
    waiting = missing(c),
    withheld = rows.filter((r) => r.status === "WITHHELD").length;
  let avg = t
    ? (rows.reduce((s, r) => s + Number(r.gpa), 0) / t).toFixed(2)
    : "—";
  main.innerHTML += `<section class="hero"><div class="tag">EXAMINATION RESULTS</div><div class="row"><div><div class="metric">${t}</div><p>Results · ${credits} credits</p></div><div class="ring" style="background:conic-gradient(var(--lime) ${t ? rate : "0%"},#506aaf 0)"><b>${rate}<small>Pass rate</small></b></div></div>
 <div class="stats">${[
   ["Passed", ranks.length],
   ["Failed", t - ranks.length - withheld],
   ["Withheld", withheld],
   ["Avg SGPA", avg],
 ]
   .map(([label, v]) => `<div><b>${v}</b><small>${label}</small></div>`)
   .join("")}</div></section>
 ${waiting.length ? btn(waiting.length + " results pending · Review →", "kind=6;go(2)", "pending") : ""}
 <div class="grid">${btn("＋ Add student", "student()")}${btn("Create report", "go(2)", "primary")}</div>
 <section><div class="row"><h2>Subject performance</h2><span class="badge">${subjects.length} papers</span></div>
 ${subjects.map(([s, w, p, b, pc], j) => `<button class="subject" onclick="distribution(${j})"><span class="row"><b>${esc(s)}</b><small>${p}/${t} passed · ${pc}　›</small></span><span class="track"><span style="width:${t ? pc : "0%"};background:${b > t / 4 ? "#e29534" : "#2479d8"}"></span></span></button>`).join("")}</section>
 <section><div class="row"><h2>Highest SGPA</h2>${btn("Rank list", "kind=1;go(2)")}</div>${ranks.slice(0, 3).map(item).join("") || "<p>No passing results yet.</p>"}</section>`;
}
function distribution(j) {
  const c = current();
  modal(
    esc(c.cols[j][0]) + " · Grade distribution",
    Object.keys(points)
      .map((g) => {
        const n = c.rows.filter((r) => r[j + 2] === g).length;
        return n
          ? `<div class="row"><b>${g}</b><progress value="${n}" max="${c.rows.length}"></progress>${n}</div>`
          : "";
      })
      .join("") + "<br>",
    () => {
      dlg.close();
      kind = 5;
      go(2);
    },
    "Full report",
  );
}
function rosterTemplate() {
  saveBook(
    "NEC-register",
    [{ name: "Register", table: [["Register", "DOB"]] }],
    true,
  );
}
function resultsTemplate() {
  saveBook(
    "NEC-grades",
    [{ name: "Grades", table: [["Register", "Name", "CS101:4", "MA101:3"]] }],
    true,
  );
}
function files() {
  const c = current();
  main.innerHTML = `<div class="tag">OFFLINE WORKSPACE</div><h1>Data centre</h1>
 <section class="stack"><h2>Import & match</h2><p>Choose a roster or grade file. A roster uses Register and DOB. Dates are checked locally and discarded. Grades come from an authorized result sheet.</p>
 ${btn("Import file", "openFile()", "primary")}
 <div class="grid">${btn("Roster XLSX", "rosterTemplate()")}${btn("Grades XLSX", "resultsTemplate()")}</div>
 <details><summary>File format & limits</summary><p>Use the first Excel worksheet or UTF-8 CSV. Register numbers must be text. Enter dates as DD/MM/YYYY. Edit subject headers as CODE:credits. Use 1–20 subjects and 1–3,000 rows. Maximum input 3 MB. Use values only.</p><p>${Object.keys(points).join(" · ")}</p>${btn("Grades CSV template", "template()")}</details></section>
 ${
   c
     ? `<section class="stack"><div class="tag">CURRENT CLASS</div><h2>${esc(c.title)}</h2>${btn("Export reusable grade CSV", "exportClass()")}${btn("Create another class", "setup()")}${btn("Delete this class", "dropClass()", "danger")}</section>
 <section class="stack"><h2>Backup · ${data.sets.length} classes</h2><p>Uninstalling clears local data. Store unencrypted exports privately. Restore a JSON file using Import file. Restoring adds copies.</p>${btn("Save JSON backup", "backup()", "primary")}</section>`
     : btn("New class", "setup()")
 }
 <small>Result Analysis 2.0 · Independent student project<br>Local analysis only · No portal sign-in</small>`;
}
function dateOK(s) {
  let a = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!a) {
    let b = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!b) return false;
    a = ["", b[3], b[2], b[1]];
  }
  let d = new Date(+a[3], +a[2] - 1, +a[1]);
  return (
    +a[3] >= 1900 &&
    d <= new Date() &&
    d.getFullYear() === +a[3] &&
    d.getMonth() + 1 === +a[2] &&
    d.getDate() === +a[1]
  );
}
function missing(c) {
  let done = new Set(c.rows.map((r) => r[0]));
  return (c.ids || []).filter((id) => !done.has(id));
}
function ingest(rows) {
  const h = rows[0]?.map((x) => x.toLowerCase().replace(/[^a-z]/g, ""));
  check(
    h &&
      [
        "register",
        "reg",
        "regno",
        "registerno",
        "registernumber",
        "registrationnumber",
      ].includes(h[0]),
    "Use the roster or grades template.",
  );
  if (h.length === 2 && ["dob", "dateofbirth"].includes(h[1])) {
    check(rows.length > 1 && rows.length <= 3001, "Add 1–3,000 students.");
    const ids = [],
      seen = new Set();
    rows.slice(1).forEach((row, j) => {
      let id = (row[0] || "").toUpperCase();
      check(
        row.length === 2 && /^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(id),
        "Check register in row " + (j + 2),
      );
      check(!seen.has(id), "Duplicate register in row " + (j + 2));
      seen.add(id);
      check(
        dateOK(row[1]),
        "Invalid DOB in row " + (j + 2) + ". Use DD/MM/YYYY.",
      );
      ids.push(id);
    });
    const c = current();
    modal(
      "Roster checked",
      `<p>${ids.length} unique registers. Dates will be discarded. Choose the result source for this roster.</p><label>Match with<select id="source"><option value="-1">Import grades later</option>${data.sets.map((s, i) => (s.cols.length ? `<option value="${i}" ${c === s ? "selected" : ""}>${esc(s.title)}</option>` : "")).join("")}</select></label>` +
        field(
          "New class name",
          "group",
          "Class " + (data.sets.length + 1),
          "required",
        ),
      () => {
        const source = data.sets[+val("source")];
        let next = {
          title: val("group"),
          cols: source?.cols || [],
          rows: source?.rows.filter((r) => seen.has(r[0])) || [],
          ids,
        };
        update(next, data.sets.length);
      },
      "Create class",
    );
    return;
  }
  rows[0][0] = "Register";
  const source = toClass(rows);
  validate(source);
  const c = current();
  if (c?.ids?.length) {
    let lookup = new Map(source.rows.map((r) => [r[0], r])),
      existing = new Map(c.rows.map((r) => [r[0], r]));
    let count = c.ids.filter((id) => lookup.has(id)).length;
    let same =
      !c.rows.length || JSON.stringify(c.cols) === JSON.stringify(source.cols);
    let matched = c.ids
      .map((id) => lookup.get(id) || existing.get(id))
      .filter(Boolean);
    modal(
      "Review match",
      `<p>${esc(c.title)} · ${count} of ${c.ids.length} registers match. ${source.rows.length - count} outside this roster.</p><p>${same ? "Matching grades replace existing grades. Unmatched records keep their previous grades." : "The subjects differ. Import as a separate class."}</p><label>Destination<select id="dest">${same && count ? '<option value="match">Update active roster</option>' : ""}<option value="new">New independent class</option></select></label>`,
      () => {
        if (val("dest") === "match")
          update({ ...c, cols: source.cols, rows: matched });
        else {
          dlg.close();
          setup(false, source);
        }
      },
      "Continue",
    );
  } else setup(false, source);
}
async function importBytes(bytes) {
  try {
    check(bytes.length <= 3000000, "File exceeds 3 MB");
    if (bytes[0] === 80 && bytes[1] === 75) ingest(await readBook(bytes));
    else receive(dec.decode(bytes));
  } catch (e) {
    alert("Import cancelled. " + e.message);
  }
}
function fromAndroid(base64) {
  importBytes(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
}
function waitingRoom(c) {
  main.innerHTML += `<section class="hero"><div class="tag">ROSTER READY</div><div class="metric">${c.ids.length}</div><p>Registers checked · Grades pending</p>${btn("Import result sheet", "openFile()")}</section>
 <section><h2>Waiting for results</h2><p>Import a grade sheet to calculate pass rates and SGPA. Pending entries stay separate from failed results.</p><div class="grid">${btn("Grades XLSX", "resultsTemplate()")}${btn("Pending CSV", "pendingCSV()")}</div></section>
 <section><h2>Register list</h2>${c.ids.map((id) => `<p class="row">${esc(id)}<small>Pending</small></p>`).join("")}</section>`;
}
function pendingCSV() {
  csv("pending", [
    ["Register", "Status"],
    ...missing(current()).map((id) => [id, "Pending"]),
  ]);
}
function gradeTable(c) {
  let gs = Object.keys(points).filter((g) =>
    c.rows.some((r) => r.slice(2).includes(g)),
  );
  return [
    ["Subject", ...gs],
    ...c.cols.map(([code], i) => [
      code,
      ...gs.map((g) => c.rows.filter((r) => r[i + 2] === g).length),
    ]),
  ];
}
function fullBook() {
  let c = current(),
    { rows, ranks, subjects } = analyze(c),
    notFound = missing(c);
  const who = (r) => (prefs.names ? [r.id, r.name] : [r.id]),
    head = prefs.names ? ["Register", "Name"] : ["Register"];
  const note = `${rows.length} results    •    ${ranks.length} passed    •    ${pct(ranks.length, rows.length)} pass rate    •    ${notFound.length} pending`;
  let set = [
    [
      "Class results",
      [
        [...head, ...c.cols.map((a) => a[0]), "SGPA", "Status"],
        ...rows.map((r) => [...who(r), ...r.grades, r.gpa, r.status]),
      ],
    ],
    [
      "Summary",
      [
        ["Measure", "Count", "Share"],
        ...["PASS", "FAIL", "WITHHELD"].map((s) => {
          let n = rows.filter((r) => r.status === s).length;
          return [s, n, pct(n, rows.length)];
        }),
        ["Pending", notFound.length, "Excluded"],
      ],
    ],
    [
      "Rank list",
      [
        ["Rank", ...head, "SGPA"],
        ...ranks.map((r, i) => [i + 1, ...who(r), r.gpa]),
      ],
    ],
    [
      "Follow up",
      [
        [...head, "Status", "Subjects"],
        ...rows
          .filter((r) => r.bad)
          .map((r) => [
            ...who(r),
            r.status,
            r.grades
              .map((g, j) => (points[g] ? "" : c.cols[j][0] + " (" + g + ")"))
              .filter(Boolean)
              .join(", "),
          ]),
      ],
    ],
    [
      "Subjects",
      [["Subject", "Credits", "Pass", "Other", "Pass %"], ...subjects],
    ],
    ["Grade distribution", gradeTable(c)],
    [
      "Pending",
      [["Register", "Status"], ...notFound.map((id) => [id, "Pending"])],
    ],
  ];
  saveBook(
    "NEC-results",
    set.map(([name, table]) => ({ name, table, note })),
  );
}
function selectedBook() {
  saveBook("NEC-report", [
    { name: types[kind], note: $("#paper p").textContent, table: tableData },
  ]);
}
