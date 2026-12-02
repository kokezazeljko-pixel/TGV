"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "@/components/LangProvider";

// A small banner at the top of the main page for the newest monthly report, so visitors find it (the report page
// has no other link from the main page). It can be closed; the choice is remembered per report. For the next report
// change REPORT and the texts.
const REPORT = "2026-11";
const TX = {
  en: { new: "New", text: "Train punctuality in Europe – November 2026: Switzerland 96%, Germany 42%", more: "Read the report", hide: "Hide" },
  de: { new: "Neu", text: "Pünktlichkeit der Züge in Europa – November 2026: Schweiz 96 %, Deutschland 42 %", more: "Zum Bericht", hide: "Ausblenden" },
  fr: { new: "Nouveau", text: "Ponctualité des trains en Europe – novembre 2026 : Suisse 96 %, Allemagne 42 %", more: "Lire le rapport", hide: "Masquer" },
  nl: { new: "Nieuw", text: "Stiptheid van treinen in Europa – november 2026: Zwitserland 96%, Duitsland 42%", more: "Lees het rapport", hide: "Verbergen" },
  es: { new: "Nuevo", text: "Puntualidad de los trenes en Europa – noviembre de 2026: Suiza 96 %, Alemania 42 %", more: "Ver el informe", hide: "Ocultar" },
};
const KEY = "tp-report-hidden-" + REPORT;

export default function ReportNews() {
  const { lang } = useLang();
  const L = TX[lang] || TX.en;
  const [hidden, setHidden] = useState(true); // shown only after the browser says it was not closed before
  useEffect(() => { try { setHidden(localStorage.getItem(KEY) === "1"); } catch { setHidden(false); } }, []);
  if (hidden) return null;
  const hide = () => { setHidden(true); try { localStorage.setItem(KEY, "1"); } catch {} };

  return (
    <aside className="rnews" aria-label={L.text}>
      <span className="rnews-tag">📊 {L.new}</span>
      <Link href={`/report/${REPORT}`} className="rnews-link"><span>{L.text}</span> <b>{L.more} →</b></Link>
      <button type="button" className="rnews-x" onClick={hide} aria-label={L.hide} title={L.hide}>×</button>
    </aside>
  );
}
