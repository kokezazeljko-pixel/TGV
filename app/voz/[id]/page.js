import { notFound } from "next/navigation";
import TrainDetail from "@/components/TrainDetail";
import OldTrain from "@/components/OldTrain";
import { getServerClient, isConfigured } from "@/lib/supabase";
import { rpcStrict } from "@/lib/rpc";
import { COUNTRIES, trainPageHref } from "@/lib/trainpage";
import { TRAIN_FIELDS } from "@/lib/format";

export const dynamic = "force-dynamic";


function decodeId(raw) {
  try { return decodeURIComponent(raw); } catch { return raw; }
}

async function loadTrain(id) {
  if (!isConfigured) return null;
  const { data } = await getServerClient().from("trains").select(TRAIN_FIELDS + ",rt_checked_at").eq("id", id).maybeSingle();
  return data;
}

// a train of an earlier day: the lasting page of its number (see components/OldTrain.js)
async function loadOld(id) {
  if (!isConfigured || id.length > 120) return null;
  const o = (await rpcStrict(getServerClient(), "train_of_id", { p_id: id }) || [])[0];
  return o && COUNTRIES.includes(o.country) ? o : null;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const t = await loadTrain(decodeId(id));
  if (!t) return { title: "Train of an earlier day", robots: { index: false, follow: true } };
  return {
    title: `${t.type} ${t.number} ${t.origin} – ${t.destination}`,
    description: `Delay and passenger reports for ${t.type} ${t.number}, departing ${t.dep}. Retard et avis des voyageurs.`,
    robots: { index: false, follow: true }, // a train page exists only for its travel day
  };
}

export default async function TrainPage({ params }) {
  const { id } = await params;
  const tid = decodeId(id), train = await loadTrain(tid);
  if (train) return <TrainDetail initialTrain={train} />;
  const old = await loadOld(tid);
  if (!old) notFound();
  return <OldTrain id={tid} href={trainPageHref(old.country, old.type, old.number)} name={`${old.type} ${old.number}`} day={old.service_date} />;
}
