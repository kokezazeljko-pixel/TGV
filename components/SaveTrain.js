"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase";
import { useSession } from "@/components/useSession";
import { useLang } from "@/components/LangProvider";
import { MT } from "@/lib/i18n-mytrains";
import { track } from "@/lib/track";

// "☆ Save train" on a train page: saved trains get email alerts (delay, cancellation, refund reminder; see notify edge function)
export default function SaveTrain({ tr }) {
  const { lang } = useLang();
  const M = MT[lang] || MT.en;
  const { session, ready } = useSession();
  const sb = getBrowserClient();
  const [saved, setSaved] = useState(null);
  const [err, setErr] = useState(null);
  const key = { country: tr.country, type: tr.type, number: String(tr.number) };

  useEffect(() => {
    if (!session || !sb) return;
    sb.from("saved_trains").select("number").match(key).maybeSingle().then(({ data }) => setSaved(!!data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id, tr.country, tr.type, tr.number]);

  if (!ready || !sb) return null;
  if (!session) {
    const here = typeof window !== "undefined" ? window.location.pathname : "/";
    return <p className="small"><Link href={`/prijava?next=${encodeURIComponent(here)}`}>{M.signIn}</Link></p>;
  }

  async function toggle() {
    setErr(null);
    if (saved) {
      const { error } = await sb.from("saved_trains").delete().match(key);
      if (!error) setSaved(false);
    } else {
      const { error } = await sb.from("saved_trains").insert({ ...key, origin: tr.origin, destination: tr.destination, dep: tr.dep });
      if (error) setErr(/row-level security/i.test(error.message) ? M.full : error.message); else { setSaved(true); track("Save train", { country: tr.country }); }
    }
  }

  return (
    <div className="savetrain">
      <button type="button" className={saved ? "primary" : "ghost"} aria-pressed={!!saved} disabled={saved === null} onClick={toggle}>{saved ? M.saved : M.save}</button>
      <span className="muted small">{M.saveHint}</span>
      {err && <div className="note err">{err}</div>}
    </div>
  );
}
