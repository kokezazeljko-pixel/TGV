"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase";
import { useSession } from "@/components/useSession";
import { useLang } from "@/components/LangProvider";
import { moveToAccount } from "@/lib/mytrains";
import { track } from "@/lib/track";

// After signing in (30.12.2026): what the account is good for. Of the first four passengers who made an account, none
// saved a train. Shown on the home page and the account page to a signed-in passenger without a saved train, until it
// is closed or its button is used (kept in this browser per account). No emails are sent because of it.
const TX = {
  en: { h: "Welcome! Never miss a delay.", p: "Save a train you take, and we email you when it is late or cancelled.", b: "Find my train", x: "Close" },
  de: { h: "Willkommen! Keine Verspätung mehr verpassen.", p: "Speichern Sie einen Zug, den Sie nehmen – wir schreiben Ihnen, wenn er verspätet ist oder ausfällt.", b: "Meinen Zug finden", x: "Schliessen" },
  fr: { h: "Bienvenue ! Ne manquez plus aucun retard.", p: "Enregistrez un train que vous prenez : nous vous écrivons s’il est en retard ou supprimé.", b: "Trouver mon train", x: "Fermer" },
  nl: { h: "Welkom! Mis geen vertraging meer.", p: "Bewaar een trein die u neemt en we mailen u als hij vertraagd is of uitvalt.", b: "Mijn trein zoeken", x: "Sluiten" },
  es: { h: "¡Bienvenido! No se pierda ningún retraso.", p: "Guarde un tren que toma y le escribiremos si va con retraso o se cancela.", b: "Buscar mi tren", x: "Cerrar" },
};
const key = (uid) => `tp-welcome-${uid}`;
const seen = (uid) => { try { return !!localStorage.getItem(key(uid)); } catch { return true; } }; // nothing can be kept: do not show it on every visit

export const FIND_ID = "find-train"; // the search box in the hero of the home page

// next: the page the passenger came from before signing in (a train page: that is where the save button is)
export default function Welcome({ next = "/" }) {
  const { lang } = useLang();
  const T = TX[lang] || TX.en;
  const { session, ready } = useSession();
  const uid = session?.user?.id || null;
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(false);
    if (!ready || !uid || seen(uid)) return;
    let alive = true;
    const sb = getBrowserClient();
    moveToAccount(sb).then(() => sb.from("saved_trains").select("number").limit(1)).then(({ data, error }) => {
      if (!alive || error || data.length) return;
      setShow(true);
      track("Welcome", { action: "shown" });
    });
    return () => { alive = false; };
  }, [ready, uid]);

  if (!show) return null;
  const done = (action) => {
    try { localStorage.setItem(key(uid), "1"); } catch {}
    track("Welcome", { action });
    setShow(false);
  };
  const find = (e) => {
    done("find");
    const box = document.getElementById(FIND_ID);
    if (box) { e.preventDefault(); box.focus(); box.scrollIntoView({ behavior: "smooth", block: "center" }); }
  };
  return (
    <section className="card welcome" aria-label={T.h}>
      <button type="button" className="mt-x" onClick={() => done("close")} aria-label={T.x} title={T.x}>×</button>
      <h3>{T.h}</h3>
      <p>{T.p}</p>
      <Link className="primary" href={/^\/(train|voz)\//.test(next) ? next : `/#${FIND_ID}`} onClick={find}>{T.b}</Link>
    </section>
  );
}
