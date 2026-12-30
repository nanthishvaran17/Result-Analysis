"use strict";
// Small OOXML writer. Text stays text, including leading-zero registers.
const xmlHdr = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  relNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const enc = new TextEncoder(),
  dec = new TextDecoder("utf-8", { fatal: true });
const crcTable = Array.from({ length: 256 }, (_, c) => {
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc(bytes) {
  let c = -1;
  for (let b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function archive(files) {
  const chunks = [],
    central = [];
  const short = (n) => [n & 255, (n >>> 8) & 255],
    long = (n) => [...short(n), ...short(n >>> 16)];
  let offset = 0,
    dirSize = 0;
  for (let [name, xml] of Object.entries(files)) {
    let file = enc.encode(xmlHdr + xml),
      path = enc.encode(name);
    let meta = [
      20,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      33,
      0,
      ...long(crc(file)),
      ...long(file.length),
      ...long(file.length),
      ...short(path.length),
      0,
      0,
    ];
    let header = Uint8Array.from([80, 75, 3, 4, ...meta, ...path]);
    let entry = Uint8Array.from([
      80,
      75,
      1,
      2,
      20,
      0,
      ...meta,
      ...Array(10).fill(0),
      ...long(offset),
      ...path,
    ]);
    chunks.push(header, file);
    central.push(entry);
    dirSize += entry.length;
    offset += header.length + file.length;
  }
  return new Blob(
    [
      ...chunks,
      ...central,
      Uint8Array.from([
        80,
        75,
        5,
        6,
        0,
        0,
        0,
        0,
        ...short(central.length),
        ...short(central.length),
        ...long(dirSize),
        ...long(offset),
        0,
        0,
      ]),
    ],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
}
function col(n) {
  return n < 26
    ? String.fromCharCode(65 + n)
    : col(Math.floor(n / 26) - 1) + col(n % 26);
}
function styles() {
  const palette = [
    "FFFFFFFF",
    "FF142E56",
    "FF146B68",
    "FFF0F5FA",
    "FFDFF6EC",
    "FFFFE4E4",
    "FFFFF1CE",
  ];
  const formats = [
    [0, 0],
    [1, 1],
    [2, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [0, 6],
    [3, 0],
    [0, 0, "left"],
    [0, 3, "left"],
    [0, 0, "center", 49],
    [0, 0, "center", 2],
  ];
  return `<styleSheet xmlns="${sheetNS}"><fonts count="4">${[11, 15, 11, 11].map((n, i) => `<font>${i ? "<b/>" : ""}<sz val="${n}"/><color rgb="${i === 1 || i === 2 ? "FFFFFFFF" : "FF162F50"}"/><name val="Times New Roman"/></font>`).join("")}</fonts><fills count="8"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${palette
    .slice(1)
    .map(
      (c) =>
        `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`,
    )
    .join(
      "",
    )}</fills><borders count="2"><border/><border>${["left", "right", "top", "bottom"].map((side) => `<${side} style="thin"><color rgb="FFCED9E7"/></${side}>`).join("")}</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${formats.length}">${formats.map(([font, fill, align = "center", num = 0]) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill ? fill + 1 : 0}" borderId="1" xfId="0" applyAlignment="1" applyNumberFormat="1"><alignment horizontal="${align}" vertical="center" wrapText="1"/></xf>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}
function worksheet(s, plain) {
  const [head, ...rows] = s.table,
    end = col(head.length - 1),
    h = plain ? 1 : 4;
  let widths = head.map((v, j) =>
    Math.min(
      42,
      Math.max(
        v === "Name" ? 31 : v === "Register" ? 22 : plain ? 24 : 12,
        ...s.table.map((r) => String(r[j] ?? "").length + 4),
      ),
    ),
  );
  if (!plain && head.length < 5)
    widths = widths.map((n) => Math.max(n, Math.ceil(85 / head.length)));
  function row(vals, num, style, height) {
    let cells = vals
      .map((v, j) => {
        let idx =
          style ??
          (v === "PASS"
            ? 4
            : ["FAIL", "RA", "AB", "SA"].includes(v)
              ? 5
              : v === "WITHHELD" || v === "W"
                ? 6
                : head[j] === "Name"
                  ? num % 2
                    ? 8
                    : 9
                  : head[j] === "SGPA"
                    ? 11
                    : head[j] === "Register"
                      ? 10
                      : num % 2
                        ? 0
                        : 3);
        let numeric =
          style == null &&
          (typeof v === "number" ||
            (head[j] === "SGPA" && Number.isFinite(+v)));
        return `<c r="${col(j)}${num}" s="${idx}" t="${numeric ? "n" : "inlineStr"}">${numeric ? "<v>" + Number(v) + "</v>" : '<is><t xml:space="preserve">' + esc(v) + "</t></is>"}</c>`;
      })
      .join("");
    let lines = Math.max(
      1,
      ...vals.map((v, j) => Math.ceil(String(v).length / (widths[j] * 0.78))),
    );
    return `<row r="${num}" ht="${height || Math.max(23, lines * 17)}" customHeight="1">${cells}</row>`;
  }
  const titles = plain
    ? ""
    : row([prefs.inst || college], 1, 1, 34) +
      row([s.name + "   •   " + current().title], 2, 7, 36) +
      row([s.note], 3, 7, 36);
  const merges = plain
    ? ""
    : `<mergeCells count="3">${[1, 2, 3].map((i) => `<mergeCell ref="A${i}:${end}${i}"/>`).join("")}</mergeCells>`;
  return `<worksheet xmlns="${sheetNS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${h}" topLeftCell="A${h + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"${plain ? ' style="10"' : ""}/>`).join("")}</cols><sheetData>${titles}${row(head, h, 2, 38)}${rows.map((r, i) => row(r, i + h + 1)).join("")}</sheetData><autoFilter ref="A${h}:${end}${h + rows.length}"/>${merges}<printOptions horizontalCentered="1"/><pageMargins left=".3" right=".3" top=".45" bottom=".55" header=".2" footer=".25"/><pageSetup paperSize="9" orientation="${head.length > 6 || prefs.wide ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;LNandha Engineering College&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>`;
}
function workbook(sheets, plain = false) {
  let files = {},
    list = (fn) => sheets.map(fn).join("");
  const rels = (items) =>
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    items
      .map(
        ([type, path], i) =>
          `<Relationship Id="rId${i + 1}" Type="${relNS}/${type}" Target="${path}"/>`,
      )
      .join("") +
    "</Relationships>";
  files["_rels/.rels"] = rels([["officeDocument", "xl/workbook.xml"]]);
  files["xl/_rels/workbook.xml.rels"] = rels([
    ...sheets.map((_, i) => [
      "worksheet",
      "worksheets/sheet" + (i + 1) + ".xml",
    ]),
    ["styles", "styles.xml"],
  ]);
  files["xl/styles.xml"] = styles();
  files["xl/workbook.xml"] =
    `<workbook xmlns="${sheetNS}" xmlns:r="${relNS}"><sheets>${list((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)}</sheets><definedNames>${list((s, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(s.name)}'!$1:$${plain ? 1 : 4}</definedName>`)}</definedNames></workbook>`;
  sheets.forEach(
    (s, i) =>
      (files["xl/worksheets/sheet" + (i + 1) + ".xml"] = worksheet(s, plain)),
  );
  let override = (path, type) =>
    `<Override PartName="/xl/${path}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;
  files["[Content_Types].xml"] =
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    override("workbook", "sheet.main") +
    override("styles", "styles") +
    list((_, i) => override("worksheets/sheet" + (i + 1), "worksheet")) +
    "</Types>";
  return archive(files);
}
async function saveBook(name, sheets, plain = false) {
  try {
    let blob = workbook(sheets, plain);
    if (window.Phone) {
      const raw = new Uint8Array(await blob.arrayBuffer());
      let result = "";
      for (let i = 0; i < raw.length; i += 24576)
        result += btoa(String.fromCharCode(...raw.subarray(i, i + 24576)));
      Phone.save(name + ".xlsx", result);
    } else {
      const a = document.createElement("a");
      a.download = name + ".xlsx";
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  } catch (e) {
    alert(e.message);
  }
}
async function readBook(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length),
    u16 = (i) => view.getUint16(i, true),
    u32 = (i) => view.getUint32(i, true);
  let pos = bytes.length - 22;
  while (pos >= 0 && u32(pos) !== 0x06054b50) pos--;
  check(pos >= 0 && u16(pos + 10) <= 300, "Invalid or unsupported workbook");
  let offset = u32(pos + 16),
    parts = {};
  for (let n = u16(pos + 10); n > 0; n--) {
    check(u32(offset) === 0x02014b50, "Invalid Excel directory");
    let size = u32(offset + 20),
      len = u16(offset + 28),
      name = dec.decode(bytes.slice(offset + 46, offset + 46 + len)),
      method = u16(offset + 10),
      start = u32(offset + 42);
    if (
      [
        "xl/worksheets/sheet1.xml",
        "xl/sharedStrings.xml",
        "xl/workbook.xml",
      ].includes(name)
    ) {
      let a = start + 30 + u16(start + 26) + u16(start + 28),
        raw = bytes.slice(a, a + size);
      check(
        (method === 0 || method === 8) && u32(offset + 24) < 9000000,
        "Sheet too large or encrypted",
      );
      if (method === 8) {
        let reader = new Blob([raw])
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw"))
            .getReader(),
          chunks = [],
          count = 0;
        for (;;) {
          let { done, value } = await reader.read();
          if (done) break;
          count += value.length;
          check(count < 9000000, "Sheet too large");
          chunks.push(value);
        }
        raw = new Uint8Array(await new Blob(chunks).arrayBuffer());
      }
      check(crc(raw) === u32(offset + 16), "Damaged Excel file");
      const xml = dec.decode(raw);
      check(!xml.includes("<!DOCTYPE"), "Unsupported XML");
      parts[name] = new DOMParser().parseFromString(xml, "application/xml");
      check(!parts[name].querySelector("parsererror"), "Invalid workbook XML");
    }
    offset += 46 + len + u16(offset + 30) + u16(offset + 32);
  }
  let sheet = parts["xl/worksheets/sheet1.xml"];
  check(sheet, "Use a standard Excel workbook with data on Sheet 1.");
  let shared = Array.from(
    parts["xl/sharedStrings.xml"]?.querySelectorAll("si") || [],
    (el) => el.textContent,
  );
  const base = parts["xl/workbook.xml"]
    ?.querySelector("workbookPr")
    ?.getAttribute("date1904");
  let rows = [];
  for (let r of sheet.querySelectorAll("sheetData row")) {
    let row = [];
    for (let cell of r.querySelectorAll("c")) {
      let idx = 0;
      for (let l of cell.getAttribute("r").match(/^[A-Z]+/)[0])
        idx = idx * 26 + l.charCodeAt(0) - 64;
      let kind = cell.getAttribute("t"),
        v = cell.querySelector("v")?.textContent || "";
      check(
        !cell.querySelector("f"),
        "Paste formulas as values before importing.",
      );
      if (kind === "s") v = shared[Number(v)] || "";
      if (kind === "inlineStr") v = cell.querySelector("is")?.textContent || "";
      if (!v.trim()) continue;
      check(idx <= 22, "Too many columns");
      if (
        idx === 2 &&
        rows[0]?.[1]?.toUpperCase() === "DOB" &&
        /^\d{4,5}$/.test(v)
      )
        v = new Date(
          (Number(v) - (["1", "true"].includes(base) ? 24107 : 25569)) *
            86400000,
        )
          .toISOString()
          .slice(0, 10);
      row[idx - 1] = v.trim();
    }
    if (row.length) rows.push(Array.from(row, (v) => v || ""));
  }
  return rows;
}
