import { useMemo } from "react";
import html from "../../../mobile/assets/index.html?raw";
import css from "../../../mobile/assets/style.css?raw";
import excel from "../../../mobile/assets/excel.js?raw";
import studio from "../../../mobile/assets/studio.js?raw";
import app from "../../../mobile/assets/app.js?raw";

// Keep browser imports in the current tab, separated by signed-in user.
export function ReportStudio({ userId }: { userId: number }) {
  const srcDoc = useMemo(() => {
    const logic = app
      .replaceAll("localStorage", "sessionStorage")
      .replace('"result-v1"', JSON.stringify("nec-session-" + Number(userId)));
    return html
      .replace(
        '<link rel="stylesheet" href="style.css" />',
        () => "<style>" + css + "</style>",
      )
      .replace(
        '<script src="excel.js"></script>',
        () => "<script>" + excel + "</script>",
      )
      .replace(
        '<script src="studio.js"></script>',
        () => "<script>" + studio + "</script>",
      )
      .replace(
        '<script src="app.js"></script>',
        () => "<script>" + logic + "</script>",
      );
  }, [userId]);
  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <p className="p-4 text-sm text-slate-700">
        Files stay in this browser tab. Export your work before closing it.
        Imports here do not update the server database.
      </p>
      <iframe
        className="w-full border-0"
        style={{height:"min(780px, 73dvh)", minHeight: "320px"}}
        title="NEC report studio"
        srcDoc={srcDoc}
      />
    </section>
  );
}
