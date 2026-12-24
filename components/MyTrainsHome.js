"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase";
import { useSession } from "@/components/useSession";
import { useLang } from "@/components/LangProvider";
import { MT } from "@/lib/i18n-mytrains";
import { TP, shortName, trainPageHref } from "@/lib/trainpage";
import { TRAIN_FIELDS, isScheduleOnly, parisNowMin, serviceMin, statusOf, toMin } from "@/lib/format";
import { currentRun, moveToAccount, readLocal, removeLocal, runDays, sameTrain } from "@/lib/mytrains";
import { track } from "@/lib/track";

const id = (r) => `${r.country}-${r.type}-${r.number}`;

// "My trains" at the top of the home page: the saved trains with today's delay. Nothing is shown to visitors without one.
export default function MyTrainsHome() {
  const { lang, t } = useLang();
  const M = MT[lang] || MT.en;
  const L = TP[lang] || TP.en;
  const { session, ready } = useSession();
  const uid = session?.user?.id || null;
  const sb = getBrowserClient();
  const [rows, setRows] = useState([]);
  const [runs, setRuns] = useState(null);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    if (!uid) { setRows(readLocal()); return; }
    moveToAccount(sb).then(() => sb.from("saved_trains").select("country,type,number,origin,destination,dep").order("created_at")).then(({ data }) => { if (alive) setRows(data || []); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, uid]);

  const which = rows.map(id).join("|");
  useEffect(() => {
    if (!rows.length || !sb) return;
    let alive = true;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      const days = runDays();
      const { data, error } = await sb.from("trains").select(TRAIN_FIELDS).in("number", [...new Set(rows.map((r) => String(r.number)))]).in("country", [...new Set(rows.map((r) => r.country))]).in("service_date", days);
      if (!alive || error) return;
      setRuns(Object.fromEntries(rows.map((r) => [id(r), currentRun(data.filter((x) => sameTrain(x, r)), days)])));
    };
    load();
    const timer = setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => { alive = false; clearInterval(timer); document.removeEventListener("visibilitychange", load); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [which]);

  if (!rows.length) return null;

  async function remove(r) {
    if (uid) { const { error } = await sb.from("saved_trains").delete().match({ country: r.country, type: r.type, number: String(r.number) }); if (error) return; }
    else removeLocal(r);
    setRows((l) => l.filter((x) => !sameTrain(x, r)));
  }
  function state(r) {
    if (!runs) return <span className="muted small">{L.loading}</span>;
    const run = runs[id(r)];
    if (!run) return <span className="muted small">{M.notToday}</span>;
    const started = serviceMin(run, parisNowMin()) >= toMin(run.dep);
    if (!started && !run.cancelled && !run.delay_min && !isScheduleOnly(run)) return <span className="muted small">{M.starts} {run.dep}</span>;
    const st = statusOf(run, t);
    return <span className={`pill ${st.cls}`}>{st.label}</span>;
  }

  return (
    <section className="card myhome" aria-label={M.title}>
      <h3>★ {M.title}</h3>
      <ul>
        {rows.map((r) => (
          <li key={id(r)}>
            <Link href={trainPageHref(r.country, r.type, r.number)} prefetch={false} onClick={() => track("My train open", { country: r.country })}>
              <span className="mt-n"><b>{r.type} {r.number}</b>{r.dep ? <span className="muted small"> {r.dep}</span> : null}</span>
              <span className="mt-r muted small">{shortName(r.origin || "")} → {shortName(r.destination || "")}</span>
            </Link>
            {state(r)}
            <button type="button" className="mt-x" onClick={() => remove(r)} aria-label={`${M.remove}: ${r.type} ${r.number}`} title={M.remove}>×</button>
          </li>
        ))}
      </ul>
      {ready && !uid && <p className="muted small">{M.homeHint} <Link href="/prijava">{M.signInShort}</Link></p>}
    </section>
  );
}
