"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase";
import { useSession } from "@/components/useSession";
import { useLang } from "@/components/LangProvider";
import { MT } from "@/lib/i18n-mytrains";
import { addLocal, isLocal, moveToAccount, removeLocal } from "@/lib/mytrains";
import { track } from "@/lib/track";

// "☆ Save train" next to the name of a train. Without an account the train is kept in this browser and listed on the
// home page; with one it is in the account and also gets email alerts (delay, cancellation, refund reminder; see the
// notify edge function). The parent is a .tline row: the button sits beside the title, the note below the subtitle.
export default function SaveTrain({ tr }) {
  const { lang } = useLang();
  const M = MT[lang] || MT.en;
  const { session, ready } = useSession();
  const sb = getBrowserClient();
  const [saved, setSaved] = useState(null);
  const [note, setNote] = useState(false); // shown right after saving
  const [err, setErr] = useState(null);
  const uid = session?.user?.id || null;
  const key = { country: tr.country, type: tr.type, number: String(tr.number) };

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setNote(false); setErr(null);
    if (!uid) { setSaved(isLocal(key)); return; }
    moveToAccount(sb).then(() => sb.from("saved_trains").select("number").match(key).maybeSingle()).then(({ data }) => { if (alive) setSaved(!!data); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, uid, tr.country, tr.type, tr.number]);

  function done(on) {
    setSaved(on); setNote(on);
    if (on) track("Save train", { country: tr.country, account: uid ? "yes" : "no" });
  }
  async function toggle() {
    setErr(null);
    const row = { ...key, origin: tr.origin, destination: tr.destination, dep: tr.dep };
    if (!uid) {
      if (saved) { removeLocal(key); return done(false); }
      const r = addLocal(row);
      return r === "ok" ? done(true) : setErr(r === "full" ? M.full : M.blocked);
    }
    if (saved) {
      const { error } = await sb.from("saved_trains").delete().match(key);
      if (!error) done(false);
    } else {
      const { error } = await sb.from("saved_trains").insert(row);
      if (error) setErr(/row-level security/i.test(error.message) ? M.full : error.message); else done(true);
    }
  }

  const here = typeof window !== "undefined" ? window.location.pathname : "/";
  return (
    <>
      <button type="button" className={`savebtn${saved ? " on" : ""}`} aria-pressed={!!saved} disabled={saved === null} onClick={toggle}>{saved ? M.saved : M.save}</button>
      {note && !err && (
        <div className="savenote" role="status">
          {uid ? M.saveHint : <>{M.savedHere} <Link href="/">{M.savedWhere}</Link>.<br /><Link href={`/prijava?next=${encodeURIComponent(here)}`}>{M.signIn}</Link></>}
        </div>
      )}
      {err && <div className="savenote err" role="alert">{err}</div>}
    </>
  );
}
