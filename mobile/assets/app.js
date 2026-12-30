"use strict";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  dlg = $("dialog"),
  key = "result-v1",
  points = {
    O: 10,
    "A+": 9,
    A: 8,
    "B+": 7,
    B: 6,
    C: 5,
    RA: 0,
    SA: 0,
    W: 0,
    AB: 0,
  },
  types = [
    "Class results",
    "Rank list",
    "Arrears & withheld",
    "Subject summary",
    "Student card",
    "Grade distribution",
    "Pending results",
  ],
  tabs = ["Overview", "Students", "Reports", "Data"];
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const options = (values, sel) =>
  values
    .map(
      (v, i) =>
        `<option value="${i}" ${i === sel ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");
const field = (label, id, v = "", extra = "") =>
  `<label>${label}<input id="${id}" maxlength="90" value="${esc(v)}" ${extra}></label>`;
const val = (id) => $("#" + id).value.trim();
const btn = (label, fn, cls = "") =>
  `<button type="button" class="${cls}" onclick="${fn}">${label}</button>`;
const pct = (n, t) =>
  t ? ((100 * n) / t).toFixed(1).replace(/\.0$/, "") + "%" : "—";
let data = JSON.parse(localStorage.getItem(key) || '{"sets":[],"active":0}'),
  tab = 0,
  kind = 0,
  person = 0,
  query = "",
  filter = 0;
const current = () => data.sets[data.active];
function check(ok, msg) {
  if (!ok) throw Error(msg);
}
function valid(t) {
  return (
    typeof t === "string" &&
    t.length <= 90 &&
    t.trim() &&
    !/^[=+@-]|[\x00-\x1f]/.test(t.trim())
  );
}
function validate(c) {
  if (c.ids !== undefined) {
    check(
      Array.isArray(c.ids) &&
        c.ids.length > 0 &&
        c.ids.length <= 3000 &&
        c.ids.every(
          (id) =>
            typeof id === "string" && /^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(id),
        ),
      "Invalid roster",
    );
    const ids = new Set(c.ids);
    check(
      ids.size === c.ids.length && c.rows.every((r) => ids.has(r[0])),
      "Use a register number from this roster.",
    );
  }
  check(valid(c.title), "Enter a class and session name.");
  check(
    Array.isArray(c.cols) &&
      (c.cols.length > 0 || (c.ids && !c.rows.length)) &&
      c.cols.length <= 20,
    "Enter 1 to 20 subjects.",
  );
  let seen = new Set();
  for (let [code, w] of c.cols) {
    check(
      typeof code === "string" &&
        /^[A-Z0-9][A-Z0-9._ -]{0,23}$/.test(code) &&
        Number.isInteger(w) &&
        w >= 1 &&
        w <= 30,
      "Use subject codes and whole credits from 1 to 30.",
    );
    check(!seen.has(code), "Repeated subject: " + code);
    seen.add(code);
  }
  seen.clear();
  check(
    Array.isArray(c.rows) && c.rows.length <= 3000,
    "Limit each class to 3,000 students.",
  );
  c.rows.forEach((r, i) => {
    check(
      Array.isArray(r) &&
        r.length === c.cols.length + 2 &&
        typeof r[0] === "string" &&
        /^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(r[0]) &&
        valid(r[1]),
      "Check register, name and column count in student row " + (i + 1),
    );
    check(!seen.has(r[0]), "Duplicate register number: " + r[0]);
    seen.add(r[0]);
    r.slice(2).forEach((g, j) =>
      check(
        typeof g === "string" &&
          Object.prototype.hasOwnProperty.call(points, g),
        "Invalid or missing grade for " + r[0] + " in " + c.cols[j][0],
      ),
    );
  });
}
function commit(next, target = 0) {
  try {
    next.sets.forEach(validate);
    const raw = JSON.stringify(next, (k, v) =>
      /^(dob|dateofbirth)$/i.test(k) ? undefined : v,
    );
    check(
      new Blob([raw]).size < 2900000,
      "Storage limit reached. Back up and remove older classes first.",
    );
    localStorage.setItem(key, raw);
    data = next;
    dlg.close();
    query = "";
    filter = person = kind = 0;
    go(target);
  } catch (e) {
    alert(e.message);
  }
}
function update(c, index = data.active, target = 0) {
  let sets = data.sets.slice();
  sets[index] = c;
  commit({ sets, active: index }, target);
}
function analyze(c) {
  const credits = c.cols.reduce((sum, col) => sum + col[1], 0);
  let rows = c.rows.map(([id, name, ...grades], index) => {
    let bad = grades.filter((g) => !points[g]).length;
    let score = grades.reduce((sum, g, i) => sum + points[g] * c.cols[i][1], 0);
    return {
      id,
      name,
      grades,
      index,
      bad,
      // Python round uses ties to even for exactly representable halves.
      gpa:
        (score * 8) % credits === 0 && ((score * 8) / credits) % 4 === 1
          ? (Math.floor((score * 100) / credits) / 100).toFixed(2)
          : (score / credits).toFixed(2),
      status: !bad
        ? "PASS"
        : bad === 1 && grades.includes("W")
          ? "WITHHELD"
          : "FAIL",
    };
  });
  let ranks = rows
    .filter((r) => !r.bad)
    .sort((a, b) => b.gpa - a.gpa || (a.id < b.id ? -1 : 1));
  let subjects = c.cols.map(([code, w], j) => {
    let passed = rows.filter((r) => points[r.grades[j]] > 0).length;
    return [code, w, passed, rows.length - passed, pct(passed, rows.length)];
  });
  return { rows, ranks, subjects, credits };
}
function modal(title, body, save, label = "Save") {
  dlg.innerHTML = `<form><h2>${title}</h2>${body}<div class="grid">${btn("Cancel", "dlg.close()")}<button class="primary">${label}</button></div></form>`;
  dlg.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    try {
      save();
    } catch (err) {
      alert(err.message);
    }
  };
  dlg.showModal();
  dlg.scrollTop = 0;
}
function setup(edit = false, imported = null) {
  const c =
    imported || (edit ? current() : { title: "", cols: [["", 3]], rows: [] });
  const locked = !!c.rows.length;
  modal(
    imported ? "Review import" : edit ? "Class settings" : "New class",
    field(
      "Class & exam session",
      "title",
      c.title,
      'required placeholder="CSE · Sem 5 · Nov 2026"',
    ) +
      `<p>${locked ? c.rows.length + " students · Subject order locked to protect grades." : "Add one row per subject with credits."}</p><div id="cols"></div>` +
      (locked ? "" : btn("+ Subject", "addColumn()")) +
      "<br><br>",
    () => {
      let cols = [...document.querySelectorAll(".col")].map((el) => [
        el.children[0].value.trim().toUpperCase(),
        Number(el.children[1].value),
      ]);
      update(
        { ...c, title: val("title"), cols },
        edit ? data.active : data.sets.length,
      );
    },
    imported ? "Import class" : "Save class",
  );
  c.cols.forEach(([code, w]) => addColumn(code, w, locked));
}
function addColumn(code = "", w = 3, locked = false) {
  let attr = locked ? "readonly" : "";
  $("#cols").insertAdjacentHTML(
    "beforeend",
    `<div class="row col" style="margin-bottom:10px"><input required placeholder="Subject code" aria-label="Subject code" maxlength="24" value="${esc(code)}" ${attr}><input required aria-label="Credits" type=number min=1 max=30 style="width:74px" value="${w}" ${attr}>${locked ? "" : btn("×", "this.parentElement.remove()")}</div>`,
  );
}
function student(i = -1) {
  let c = current(),
    r = c.rows[i] || ["", ""];
  modal(
    i < 0 ? "Add student" : "Edit student",
    field("Register number", "reg", r[0], "required") +
      field("Student name", "name", r[1], "required") +
      `<div class="grid">${c.cols
        .map(
          ([code, w], j) =>
            `<label>${esc(code)} · ${w} cr<select required id="g${j}"><option value="">Grade</option>${Object.keys(
              points,
            )
              .map(
                (g) =>
                  `<option ${r[j + 2] === g ? "selected" : ""}>${g}</option>`,
              )
              .join("")}</select></label>`,
        )
        .join("")}</div>` +
      (i < 0
        ? ""
        : `<div class="grid" style="margin-bottom:14px">${btn("Report card", "dlg.close();kind=4;person=" + i + ";go(2)")}${btn("Delete", "removeRow(" + i + ")", "danger")}</div>`),
    () => {
      let rows = c.rows.slice();
      rows[i < 0 ? rows.length : i] = [
        val("reg").toUpperCase(),
        val("name"),
        ...c.cols.map((_, j) => val("g" + j)),
      ];
      update({ ...c, rows }, data.active, 1);
    },
  );
}
function removeRow(i) {
  let c = current();
  if (confirm("Delete " + c.rows[i][1] + "?"))
    update({ ...c, rows: c.rows.filter((_, j) => i !== j) }, data.active, 1);
}
function goBack() {
  if (dlg.open) {
    dlg.close();
    return true;
  }
  if (tab) {
    go(0);
    return true;
  }
  return false;
}

const icons = [
  "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  "M16 21v-2a6 6 0 0 0-12 0v2 M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7 M18 14q4 1 3 7",
  "M5 2h10l5 5v15H5z M9 16v-4 M13 16V8 M17 16v-6",
  "M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6 M3 12a9 3 0 0 0 18 0",
];
function go(n) {
  tab = n;
  main.classList.remove("enter");
  void main.offsetWidth;
  main.classList.add("enter");
  scrollTo(0, 0);
  $("nav").innerHTML = tabs
    .map((t, i) =>
      btn(
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${icons[i]}"/></svg>${t}`,
        "go(" + i + ")",
        n === i ? "selected" : "",
      ),
    )
    .join("");
  let c = current();
  if (n === 3) return files();
  if (!c) return start();
  main.innerHTML =
    '<div class="row switcher"><select aria-label="Active class" onchange="commit({...data,active:+this.value},tab)">' +
    options(
      data.sets.map((s) => s.title),
      data.active,
    ) +
    "</select>" +
    btn("Edit", "setup(true)") +
    "</div>";
  if (!c.cols.length || (!c.rows.length && c.ids)) return waitingRoom(c);
  const total = c.rows.length;
  if (n === 0) dashboard(c, analyze(c));
  if (n === 1) {
    main.innerHTML += `<br><div class="row"><h2>${total} students</h2>${btn("＋ Add student", "student()", "primary")}</div><input type=search placeholder="Search name or register" value="${esc(query)}" oninput="query=this.value;list()"><select aria-label="Status" onchange="filter=+this.value;list()">${options(["All results", "Pass", "Fail", "Withheld"], filter)}</select><div id="list"></div>`;
    list();
  }
  if (n === 2) {
    if (total) reports();
    else
      main.innerHTML +=
        "<section>Add student grades to enable reports.</section>" +
        btn("Add student", "student()", "primary");
  }
}
function item(r) {
  return btn(
    `<span>${esc(r.name)}<small>${esc(r.id)}</small></span><span>${r.gpa}<small class="${r.status}">${r.status}</small></span>`,
    "student(" + r.index + ")",
    "item",
  );
}
function list() {
  $("#list").innerHTML =
    analyze(current())
      .rows.filter(
        (r) =>
          (r.name + " " + r.id).toLowerCase().includes(query.toLowerCase()) &&
          (!filter || r.status === ["", "PASS", "FAIL", "WITHHELD"][filter]),
      )
      .map(item)
      .join("") || "<section>No matching results.</section>";
}

function dropClass() {
  if (confirm("Permanently delete " + current().title + " and all its grades?"))
    commit({ sets: data.sets.filter((_, i) => i !== data.active), active: 0 });
}
function save(name, raw) {
  if (window.Phone) return Phone.save(name, raw);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([raw]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function csv(name, rows) {
  save(
    name + ".csv",
    "\ufeff" +
      rows
        .map((row) =>
          row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
        )
        .join("\r\n"),
  );
}
function exportClass() {
  let c = current();
  csv("class", [
    ["Register", "Name", ...c.cols.map((col) => col.join(":"))],
    ...c.rows,
  ]);
}
function template() {
  csv("template", [["Register", "Name", "CS101:4", "MA101:3"]]);
}
function backup() {
  save("results-backup.json", JSON.stringify(data));
}
function openFile() {
  if (window.Phone) Phone.open();
  else $("#file").click();
}
function csvRows(text) {
  let rows = [],
    row = [],
    s = "",
    quote = false;
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    if (ch === '"') {
      if (quote && text[i + 1] === '"') {
        s += '"';
        i++;
      } else quote = !quote;
    } else if (!quote && (ch === "," || ch === "\n" || ch === "\r")) {
      row.push(s.trim());
      s = "";
      if (ch !== ",") {
        if (row.length > 1 || row[0]) rows.push(row);
        row = [];
      }
    } else s += ch;
  }
  check(!quote, "Unclosed CSV quote");
  if (s || row.length) rows.push([...row, s.trim()]);
  return rows;
}
function parseCSV(text) {
  return toClass(csvRows(text));
}
function toClass(rows) {
  let [h, ...rs] = rows;
  check(
    h && h.slice(0, 2).join(",").toLowerCase() === "register,name",
    "Expected Register,Name,CODE:credits. Use the CSV template.",
  );
  let cols = h.slice(2).map((x) => {
    const parts = x.split(":");
    check(parts.length === 2, "Missing subject or credits");
    return [parts[0].trim().toUpperCase(), Number(parts[1])];
  });
  return {
    title: "Imported class",
    cols,
    rows: rs.map((row) => row.map((v, j) => (j === 1 ? v : v.toUpperCase()))),
  };
}
function receive(raw) {
  try {
    raw = raw.trim();
    if (raw.startsWith("{")) {
      const b = JSON.parse(raw);
      check(
        Array.isArray(b.sets) &&
          b.sets.length &&
          Number.isInteger(b.active) &&
          b.sets[b.active],
        "Invalid backup",
      );
      b.sets.forEach(validate);
      if (
        confirm(
          "Restore " + b.sets.length + " classes alongside existing classes?",
        )
      )
        commit({
          sets: data.sets.concat(b.sets),
          active: data.sets.length + b.active,
        });
    } else {
      ingest(csvRows(raw));
    }
  } catch (e) {
    alert("Import cancelled. " + e.message);
  }
}

let prefs = {
    inst: college,
    ...JSON.parse(localStorage.getItem("format") || "{}"),
  },
  tableData;
function reports() {
  let c = current();
  main.innerHTML += `<section><h2>Report studio</h2><label>Report<select id="kind" onchange="kind=+this.value;go(2)">${options(types, kind)}</select></label>
 ${
   kind === 4
     ? `<label>Student<select onchange="person=+this.value;preview()">${options(
         c.rows.map((r) => r[0] + " · " + r[1]),
         person,
       )}</select></label>`
     : ""
 }
 <details><summary>Customize layout</summary><div oninput="preview()">
 ${field("Institution", "inst", prefs.inst)}${field("Custom heading", "heading", prefs["title" + kind])}
 <div class="grid"><label>Style<select id="theme">${options(["Academic", "Teal", "Monochrome"], prefs.theme || 0)}</select></label>
 <label>A4 page<select id="wide">${options(["Portrait", "Landscape"], prefs.wide || 0)}</select></label></div>
 ${field("Left signature", "left", prefs.left ?? "Faculty") + field("Right signature", "right", prefs.right ?? "HOD")}
 <label><input id="names" type="checkbox" ${prefs.names === false ? "" : "checked"}> Include names</label>
 <label><input id="details" type="checkbox" ${prefs.details ? "checked" : ""}> Include grades in class results</label>
 </div></details><br><div class="grid">${btn("Save PDF / Print", "printReport()", "primary")}${btn("Report CSV", "reportCSV()")}</div><div class="grid" style="margin-top:10px">${btn("Excel · This report", "selectedBook()")}${btn("Excel · 7 sheets", "fullBook()", "excel")}</div></section><div class="tag">Preview</div><article id="paper"></article>`;
  preview();
}
function preview() {
  const c = current(),
    { rows, ranks, subjects, credits } = analyze(c);
  Object.assign(prefs, {
    inst: val("inst"),
    ["title" + kind]: val("heading"),
    theme: +val("theme"),
    wide: +val("wide"),
    left: val("left"),
    right: val("right"),
    names: $("#names").checked,
    details: $("#details").checked,
  });
  localStorage.setItem("format", JSON.stringify(prefs));
  let who = (r) => (prefs.names ? [r.id, r.name] : [r.id]),
    head = prefs.names ? ["Register", "Name"] : ["Register"];
  let note = `${rows.length} students · ${ranks.length} passed · ${pct(ranks.length, rows.length)} pass rate`;
  let grades = kind === 0 && prefs.details;
  if (kind === 0)
    tableData = [
      [...head, ...(grades ? c.cols.map((a) => a[0]) : []), "SGPA", "Status"],
      ...rows.map((r) => [
        ...who(r),
        ...(grades ? r.grades : []),
        r.gpa,
        r.status,
      ]),
    ];
  if (kind === 1)
    tableData = [
      ["Rank", ...head, "SGPA"],
      ...ranks.map((r, i) => [i + 1, ...who(r), r.gpa]),
    ];
  if (kind === 2)
    tableData = [
      [...head, "Status", "Subjects"],
      ...rows
        .filter((r) => r.bad)
        .sort((a, b) => b.bad - a.bad)
        .map((r) => [
          ...who(r),
          r.status,
          r.grades
            .map((g, j) => (points[g] ? "" : c.cols[j][0] + " (" + g + ")"))
            .filter(Boolean)
            .join(", "),
        ]),
    ];
  if (kind === 3)
    tableData = [
      ["Subject", "Credits", "Pass", "Other", "Pass %"],
      ...subjects,
    ];
  if (kind === 4) {
    let r = rows[person] || rows[0];
    note = who(r).join(" · ") + " · SGPA " + r.gpa + " · " + r.status;
    tableData = [
      ["Subject", "Credits", "Grade", "Points"],
      ...c.cols.map(([code, w], i) => [
        code,
        w,
        r.grades[i],
        points[r.grades[i]],
      ]),
    ];
  }
  if (kind === 5) tableData = gradeTable(c);
  if (kind === 6)
    tableData = [
      ["Register", "Status"],
      ...missing(c).map((id) => [id, "Pending"]),
    ];
  if (c.ids && kind !== 4) note += " · " + missing(c).length + " pending";
  const tr = (row, tag) =>
    "<tr>" + row.map((x) => `<${tag}>${esc(x)}</${tag}>`).join("") + "</tr>";
  let paper = $("#paper");
  paper.style.setProperty(
    "--accent",
    ["#233e63", "#086859", "#303030"][prefs.theme],
  );
  paper.style.fontFamily = prefs.theme
    ? "system-ui"
    : '"Times New Roman",serif';
  const width = prefs.wide ? 11 : 8,
    keep = kind === 0 && prefs.names ? 2 : 1;
  let groups = [];
  for (let start = keep; start < tableData[0].length; start += width - keep) {
    let block = tableData.map((row) => [
      ...row.slice(0, keep),
      ...row.slice(start, start + width - keep),
    ]);
    groups.push(block);
  }
  paper.innerHTML =
    `<style>@page{size:A4 ${prefs.wide ? "landscape" : "portrait"};margin:12mm}</style>` +
    groups
      .map(
        (block, i) => `<div class="sheet">
 <div class="letter"><b>${esc(prefs.inst)}</b><h2>${esc(val("heading") || types[kind])}</h2><b>${esc(c.title)}</b>${groups.length > 1 ? " · Part " + (i + 1) + " of " + groups.length : ""}<p>${esc(note)}</p></div>
 <table><thead>${tr(block[0],"th")}</thead>
 <tbody>${block.slice(1,Math.max(1,block.length-3)).map(r=>tr(r,"td")).join("")}</tbody>
 <tbody class="ending">${block.slice(Math.max(1,block.length-3)).map(r=>tr(r,"td")).join("")}
 <tr class="signatures"><td colspan="${block[0].length}">${block.length===1?"No matching results.":""}
 <footer class="row"><b>${esc(prefs.left)}</b><b>${esc(prefs.right)}</b></footer></td></tr></tbody></table></div>`,
      )
      .join("");
}
function printReport() {
  if (window.Phone) Phone.print(!!prefs.wide);
  else window.print();
}
function reportCSV() {
  csv(
    "report-" + kind,
    kind === 4
      ? [[current().title], [$("#paper p").textContent], ...tableData]
      : tableData,
  );
}
go(0);
