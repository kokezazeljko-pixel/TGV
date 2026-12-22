"use client";

// Delay confirmation for one train on one day: planned and real time at every stop, the delay at the
// destination and the railway's claim link. Read with the visitor's own sign-in, so the database decides
// which days they may see (the travel day free, earlier days with the paid extra). "Save as PDF" prints the page.
import Link from "next/link";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase";
import { useSession } from "@/components/useSession";
import { useLang } from "@/components/LangProvider";
import { TRAIN_FIELDS, toMin, stopMins, parisDate, noLiveStop } from "@/lib/format";
import { ct, fill, finalDelay, refundThreshold, CLAIM, CLAIM_EU } from "@/lib/certificate";
import { trainPageHref } from "@/lib/trainpage";
import { CLAIM_PAGES } from "@/lib/claim";
import { track } from "@/lib/track";
import { SupportCard } from "@/components/Support";

const hhmm = (m) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };

export default function Certificate({ id }) {
  const { lang } = useLang();
  const C = ct(lang);
  const { session, ready } = useSession();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    if (!ready) return;
    if (!session) { setState({ loading: false }); return; }
    const sb = getBrowserClient();
    (async () => {
      const { data: train } = await sb.from("trains").select(TRAIN_FIELDS).eq("id", id).maybeSingle();
      if (train) return setState({ train });
      const day = id.slice(0, 10);
      const { data: acc } = await sb.from("history_access").select("until").maybeSingle();
      const hasAccess = acc?.until && Date.parse(acc.until) > Date.now();
      setState({ locked: /^\d{4}-\d{2}-\d{2}$/.test(day) && day < parisDate() && !hasAccess });
    })();
  }, [id, session, ready]);
  // what the visitor got: asked to sign in, the paid lock, the confirmation itself, or no such train
  useEffect(() => {
    if (!ready || state.loading) return;
    track("Certificate page", { result: !session ? "sign-in" : state.locked ? "locked" : state.train ? "shown" : "not-found" });
  }, [ready, state, session]);

  const next = `/certificate/${encodeURIComponent(id)}`;
  if (!ready || state.loading) return <section className="card"><p className="muted">{C.loading}</p></section>;
  if (!session) return (
    <section className="card">
      <h2>{C.title}</h2>
      <p>{C.signIn}</p>
      <Link className="primary" href={`/prijava?next=${encodeURIComponent(next)}`}>{C.signInBtn}</Link>
    </section>
  );
  if (state.locked) return (
    <section className="card">
      <h2>{C.title}</h2>
      <p>{C.paid}</p>
      <Link className="primary" href="/">{C.paidLink} →</Link>
    </section>
  );
  if (!state.train) return <section className="card"><h2>{C.title}</h2><p>{C.notFound}</p></section>;

  const tr = state.train;
  const country = tr.country || "fr";
  const live = !!tr.rt_updated_at;
  const stops = tr.stops || [];
  const known = (s) => live && !tr.cancelled && !noLiveStop(tr, s); // GoVolta abroad: no times in the feed
  const endKnown = live && !noLiveStop(tr, stops.filter((s) => !s.skipped).at(-1));
  const mins = stopMins(stops);
  const fd = finalDelay(tr);
  const thr = refundThreshold(country, tr.type);
  const date = new Date(tr.service_date + "T12:00:00Z").toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const made = new Date().toLocaleString(lang, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });
  const claim = CLAIM[country] || CLAIM_EU;

  return (
    <article className="card cert">
      <div className="cert-head">
        <div>
          <p className="cert-brand">Train <b>Punctuality</b></p>
          <h2>{C.title}</h2>
        </div>
        <div className="cert-actions noprint">
          <button type="button" className="primary" onClick={() => window.print()}>{C.pdf}</button>
        </div>
      </div>

      <dl className="cert-meta">
        <dt>{C.train}</dt><dd><b>{tr.type} {tr.number}</b></dd>
        <dt>{C.route}</dt><dd>{tr.origin} → {tr.destination}</dd>
        <dt>{C.date}</dt><dd>{date}</dd>
      </dl>

      {tr.cancelled ? (
        <p className="cert-sum d-bad"><b>{C.cancelled}</b></p>
      ) : endKnown ? (
        <p className="cert-sum">{C.arrDelay}: <b className={fd >= thr ? "d-bad" : ""}>+{fd} min</b> · {fill(fd >= thr ? C.refundYes : C.refundNo, { m: thr })}</p>
      ) : (
        <p className="cert-sum muted">{live ? C.noLiveEnd : C.noLive}</p>
      )}

      {stops.length > 0 && (
        <table className="cert-table">
          <thead><tr><th>{C.station}</th><th>{C.planned}</th><th>{C.actual}</th><th>{C.delay}</th></tr></thead>
          <tbody>
            {stops.map((s, i) => {
              const tag = i === 0 ? C.dep : i === stops.length - 1 ? C.arr : "";
              const d = s.delay || 0;
              return (
                <tr key={s.seq ?? i} className={s.skipped ? "skipped" : ""}>
                  <td>{s.name}</td>
                  <td className="num">{tag && <span className="muted">{tag} </span>}{s.time || hhmm(toMin(s.dep || s.arr || "0:0"))}</td>
                  <td className="num">{s.skipped ? C.skipped : !known(s) ? "–" : hhmm(mins[i] + d)}</td>
                  <td className={`num ${d >= 15 ? "d-bad" : d >= 5 ? "d-warn" : ""}`}>{s.skipped || !known(s) ? "–" : d ? `+${d}` : "0"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <p className="small muted cert-note">{C.note}</p>
      <p className="small muted">{fill(C.made, { d: made, id: tr.id })}</p>

      <p className="cert-links noprint">
        <a className="primary" href={claim} target="_blank" rel="noopener noreferrer">{C.claim} ↗</a>
        {/^\d+$/.test(tr.number || "") && <Link href={trainPageHref(country, tr.type, tr.number)} prefetch={false}>{C.trainPage}</Link>}
        <Link href={`/voz/${encodeURIComponent(tr.id)}`} prefetch={false}>{tr.type} {tr.number}</Link>
        <Link href={(CLAIM_PAGES[lang] || CLAIM_PAGES.en).path} prefetch={false}>{(CLAIM_PAGES[lang] || CLAIM_PAGES.en).rulesTitle}</Link>
      </p>
      <SupportCard from="certificate" />
    </article>
  );
}

