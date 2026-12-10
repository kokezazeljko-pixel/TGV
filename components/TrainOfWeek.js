"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "@/components/LangProvider";
import { getBrowserClient } from "@/lib/supabase";
import { trainPageHref } from "@/lib/trainpage";

// Banner for the train of the week (10.12.2026), the train of that week's YouTube Short: a click opens its page.
// The text comes from the database (site_notes, key 'train_of_week'), so a new week needs no new version of the site:
// {week, country, type, number, from, to, ontime, runs, avg}. It can be closed; the choice is remembered per week.
const TX = {
  en: { tag: "Train of the week", text: (d) => `${d.type} ${d.number} ${d.from} → ${d.to}: on time ${d.ontime} of ${d.runs} days, on average ${d.avg} min late`, more: "See the train", hide: "Hide" },
  de: { tag: "Zug der Woche", text: (d) => `${d.type} ${d.number} ${d.from} → ${d.to}: an ${d.ontime} von ${d.runs} Tagen pünktlich, im Schnitt ${d.avg} Min. Verspätung`, more: "Zum Zug", hide: "Ausblenden" },
  fr: { tag: "Train de la semaine", text: (d) => `${d.type} ${d.number} ${d.from} → ${d.to} : à l’heure ${d.ontime} jour(s) sur ${d.runs}, en moyenne ${d.avg} min de retard`, more: "Voir le train", hide: "Masquer" },
  nl: { tag: "Trein van de week", text: (d) => `${d.type} ${d.number} ${d.from} → ${d.to}: ${d.ontime} van ${d.runs} dagen op tijd, gemiddeld ${d.avg} min vertraging`, more: "Bekijk de trein", hide: "Verbergen" },
  es: { tag: "Tren de la semana", text: (d) => `${d.type} ${d.number} ${d.from} → ${d.to}: puntual ${d.ontime} de ${d.runs} días, de media ${d.avg} min de retraso`, more: "Ver el tren", hide: "Ocultar" },
};

export default function TrainOfWeek() {
  const { lang } = useLang();
  const L = TX[lang] || TX.en;
  const [d, setD] = useState(null);
  useEffect(() => {
    const sb = getBrowserClient();
    if (!sb) return;
    let alive = true;
    sb.from("site_notes").select("data").eq("key", "train_of_week").maybeSingle().then(({ data }) => {
      const x = data?.data;
      if (!alive || !x?.number || !x?.type || !x?.country) return;
      try { if (localStorage.getItem("tp-totw-hidden-" + x.week) === "1") return; } catch {}
      setD(x);
    });
    return () => { alive = false; };
  }, []);
  if (!d) return null;
  const hide = () => { setD(null); try { localStorage.setItem("tp-totw-hidden-" + d.week, "1"); } catch {} };
  return (
    <aside className="rnews totw" aria-label={L.tag}>
      <span className="rnews-tag">🚆 {L.tag}</span>
      <Link href={trainPageHref(d.country, d.type, d.number)} prefetch={false} className="rnews-link"><span>{L.text(d)}</span> <b>{L.more} →</b></Link>
      <button type="button" className="rnews-x" onClick={hide} aria-label={L.hide} title={L.hide}>×</button>
    </aside>
  );
}
