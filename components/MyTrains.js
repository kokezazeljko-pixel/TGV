"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase";
import { useLang } from "@/components/LangProvider";
import { MT } from "@/lib/i18n-mytrains";
import { moveToAccount } from "@/lib/mytrains";
import { shortName, trainPageHref } from "@/lib/trainpage";

const STEPS = [5, 10, 15, 30, 60];

// "My trains" card on the account page: saved trains, alert threshold, alerts on/off, remove
export default function MyTrains({ uid }) {
  const { lang } = useLang();
  const M = MT[lang] || MT.en;
  const sb = getBrowserClient();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    moveToAccount(sb).then(() => sb.from("saved_trains").select("country,type,number,origin,destination,dep,min_delay,notify").order("created_at")).then(({ data }) => setRows(data || []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const key = (r) => ({ country: r.country, type: r.type, number: r.number });
  const same = (a, b) => a.country === b.country && a.type === b.type && a.number === b.number;
  async function patch(r, change) {
    const { error } = await sb.from("saved_trains").update(change).match(key(r));
    if (!error) setRows((rs) => rs.map((x) => (same(x, r) ? { ...x, ...change } : x)));
  }
  async function remove(r) {
    const { error } = await sb.from("saved_trains").delete().match(key(r));
    if (!error) setRows((rs) => rs.filter((x) => !same(x, r)));
  }

  return (
    <section className="card stack" id="my-trains">
      <h3>{M.title}</h3>
      {rows === null ? <p className="muted">…</p> : rows.length === 0 ? <p className="muted">{M.none}</p> : (
        <ul className="mytrains">
          {rows.map((r) => (
            <li key={`${r.country}-${r.type}-${r.number}`}>
              <Link href={trainPageHref(r.country, r.type, r.number)} prefetch={false}><b>{r.type} {r.number}</b></Link>
              <span className="muted small"> {shortName(r.origin || "")} → {shortName(r.destination || "")}{r.dep ? ` · ${r.dep}` : ""}</span>
              <div className="frow small">
                <label className="check"><input type="checkbox" checked={r.notify} onChange={(e) => patch(r, { notify: e.target.checked })} /> <span>{M.alerts}</span></label>
                <label>{M.alertFrom}{" "}
                  <select value={r.min_delay} disabled={!r.notify} onChange={(e) => patch(r, { min_delay: Number(e.target.value) })}>
                    {STEPS.map((m) => <option key={m} value={m}>{m} {M.min}</option>)}
                  </select>
                </label>
                <button type="button" className="linkbtn" onClick={() => remove(r)}>{M.remove}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="note">{M.how}</p>
    </section>
  );
}
