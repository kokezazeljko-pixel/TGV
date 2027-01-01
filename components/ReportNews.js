"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "@/components/LangProvider";

// A small banner at the top of the main page for the newest monthly report, so visitors find it (the report page
// has no other link from the main page). It can be closed; the choice is remembered per report. For the next report
// change REPORT and the texts.
const REPORT = "2026-12";
const TX = {
  en: { new: "New", text: "Train punctuality in Europe – December 2026: Switzerland 97%, Germany 52%", more: "Read the report", hide: "Hide" },
  de: { new: "Neu", text: "Pünktlichkeit der Züge in Europa – Dezember 2026: Schweiz 97 %, Deutschland 52 %", more: "Zum Bericht", hide: "Ausblenden" },
  fr: { new: "Nouveau", text: "Ponctualité des trains en Europe – décembre 2026 : Suisse 97 %, Allemagne 52 %", more: "Lire le rapport", hide: "Masquer" },
  nl: { new: "Nieuw", text: "Stiptheid van treinen in Europa – december 2026: Zwitserland 97%, Duitsland 52%", more: "Lees het rapport", hide: "Verbergen" },
  es: { new: "Nuevo", text: "Puntualidad de los trenes en Europa – diciembre de 2026: Suiza 97 %, Alemania 52 %", more: "Ver el informe", hide: "Ocultar" },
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
