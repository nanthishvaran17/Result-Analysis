import type { ResultMatrix } from "../types";

export function PhoneExport({ matrix }: { matrix: ResultMatrix }) {
  const { columns, rows } = matrix;
  const complete =
    columns.length > 0 &&
    rows.length > 0 &&
    rows.length <= 3000 &&
    columns.length <= 20 &&
    columns.every(
      (c) =>
        /^[A-Z0-9][A-Z0-9._ -]{0,23}$/i.test(c.code) &&
        Number.isInteger(c.credits) &&
        c.credits >= 1 &&
        c.credits <= 30,
    ) &&
    rows.every(
      (r) =>
        /^[A-Z0-9][A-Z0-9./_-]{0,39}$/i.test(r.register_number) &&
        r.student_name.trim().length > 0 &&
        r.student_name.length <= 90 &&
        !/^[=+@-]|[\x00-\x1f]/.test(r.student_name.trim()) &&
        columns.every((c) =>
          /^(O|A\+?|B\+?|C|RA|SA|W|AB)$/i.test(r.grades[c.code] || ""),
        ),
    );
  function download() {
    const data = [
      ["Register", "Name", ...columns.map((c) => c.code + ":" + c.credits)],
      ...rows.map((r) => [
        r.register_number,
        r.student_name,
        ...columns.map((c) => r.grades[c.code]),
      ]),
    ];
    const csv = data
      .map((row) => row.map((v) => '"' + v.replace(/"/g, '""') + '"').join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = matrix.session_code + "-mobile.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  return (
    <button
      disabled={!complete}
      title={
        complete
          ? "Export the full loaded matrix for Android"
          : "Check grade completeness, identifiers and Android class limits"
      }
      className="rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
      onClick={download}
    >
      Android CSV ({rows.length})
    </button>
  );
}
