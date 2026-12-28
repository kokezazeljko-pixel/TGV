"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getBrowserClient } from "@/lib/supabase";
import { useSession } from "@/components/useSession";
import { useLang } from "@/components/LangProvider";
import TrainDetail from "@/components/TrainDetail";
import { TRAIN_FIELDS } from "@/lib/format";

// A link to a train of an earlier day (28.12.2026). The server reads without a sign-in, so it cannot see earlier days:
// before, such a link was "Train not found", also for a passenger who had paid for earlier days and clicked the train
// on the board. Now: with access the old day opens as usual; everybody else goes on to the train's lasting page.
const TX = {
  en: ["This link was for {d}.", "Open {n} today"],
  de: ["Dieser Link war für den {d}.", "{n} heute öffnen"],
  fr: ["Ce lien était pour le {d}.", "Ouvrir {n} aujourd’hui"],
  nl: ["Deze link was voor {d}.", "{n} vandaag openen"],
  es: ["Este enlace era del {d}.", "Abrir {n} de hoy"],
};

export default function OldTrain({ id, href, name, day }) {
  const { lang } = useLang();
  const { session, ready } = useSession();
  const router = useRouter();
  const [train, setTrain] = useState(null);
  const userId = session?.user?.id || null;

  useEffect(() => {
    if (!ready || train) return;
    if (!userId) { router.replace(href); return; }
    let on = true;
    getBrowserClient().from("trains").select(TRAIN_FIELDS + ",rt_checked_at").eq("id", id).maybeSingle().then(({ data }) => {
      if (!on) return;
      if (data) setTrain(data); else router.replace(href);
    });
    return () => { on = false; };
  }, [ready, userId, id, href, router, train]);

  if (train) return <TrainDetail initialTrain={train} />;
  const [was, open] = TX[lang] || TX.en;
  const d = new Date(day + "T12:00:00Z").toLocaleDateString(lang === "en" ? "en-GB" : lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="narrow card stack">
      <h2>{name}</h2>
      <p className="muted">{was.replace("{d}", d)}</p>
      <Link className="primary" href={href} prefetch={false}>{open.replace("{n}", name)}</Link>
    </div>
  );
}
