// Supabase Edge funkcija: kašnjenja uživo iz OJP 2.0 za švajcarske vozove kojih nema u švajcarskom GTFS-RT feedu
// (IR 75 Konstanz–Luzern, IC Singen–Zürich, ...). Pokreće je cron na 3 minuta.
// Kandidati (rt_candidates_ojp): švajcarski vozovi u vožnji koji posle polaska još nemaju podatke uživo, ili koje
// je već pratio OJP (rt_source "ojp:<JourneyRef>"). Za svaki: OJPTripInfoRequest po JourneyRef-u (zapamćen, ili
// pogođen za SBB), a ako ga nema, OJPStopEventRequest na sledećoj švajcarskoj stanici voza da se nađe JourneyRef.
// Ključ: Edge Function secret SWISS_OJP_API_KEY (besplatno: 20 000 poziva dnevno, 50 u minuti).
// Zaštita: x-cron-token (Vault) kao kod ostalih. Izvorni kod je ovde; za objavljivanje se spaja u index.ts (bun build).
import { OJP_URL, stopEventRequest, tripInfoRequest, guessJourneyRef, parseOjp, ojpUpdate, pickStation } from "../../../ingest/lib/swiss-ojp.mjs";

const URL_ = Deno.env.get("SUPABASE_URL");
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const OJP_KEY = Deno.env.get("SWISS_OJP_API_KEY") || "";
const MAX_CALLS = 40; // po pokretanju (limit je 50 u minuti)

async function rpc(fn, args) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${fn} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let calls = 0;
async function ojp(xml) {
  calls++;
  const res = await fetch(OJP_URL, { method: "POST", headers: { Authorization: `Bearer ${OJP_KEY}`, "Content-Type": "application/xml", "User-Agent": "TrainPunctuality/1.0 (+https://www.trainpunctuality.com)" }, body: xml });
  if (!res.ok) throw new Error(`ojp -> ${res.status}`);
  return parseOjp(await res.text());
}

async function run() {
  const t0 = Date.now();
  const rows = await rpc("rt_candidates_ojp", {});
  const now = Math.floor(Date.now() / 1000), nowIso = new Date().toISOString();
  const payload = [];
  let found = 0, guessed = 0, searched = 0, missing = 0, errors = 0;
  for (const r0 of rows) {
    if (calls >= MAX_CALLS - 1) break;
    const row = { ...r0, stops: (r0.stops || []).map(([seq, id, arr, dep, delay]) => ({ seq, id, arr, dep, delay })) };
    const day = String(row.service_date);
    const same = (e) => e.number === row.number && (!e.day || e.day === day);
    try {
      const known = String(row.rt_source || "").startsWith("ojp:") ? row.rt_source.slice(4) : null;
      let ev = (await ojp(tripInfoRequest(known || guessJourneyRef(row.number), day, nowIso))).find(same);
      if (ev && !known) guessed++;
      if (!ev) {
        const st = pickStation(row, now);
        if (st) { searched++; ev = (await ojp(stopEventRequest(st.key, new Date(st.at * 1000).toISOString(), nowIso, 12))).find(same); }
      }
      if (!ev) { missing++; continue; }
      found++;
      const u = ojpUpdate(row, ev, now);
      if (u) payload.push({ ...u, ref: ev.ref || known });
    } catch (e) {
      errors++;
      console.error(row.id, String(e));
    }
  }
  const written = payload.length ? await rpc("apply_rt_delays_ojp", { payload }) : 0;
  return { candidates: rows.length, calls, found, guessed, searched, missing, errors, live: payload.length, written, ms: Date.now() - t0 };
}

Deno.serve(async (req) => {
  const token = req.headers.get("x-cron-token") || "";
  if (!token || !(await rpc("cron_token_ok", { t: token }))) return json({ error: "forbidden" }, 403);
  if (!OJP_KEY) return json({ error: "SWISS_OJP_API_KEY is not set (Edge Functions → Secrets)" }, 500);
  try {
    calls = 0;
    const out = await run();
    console.log(JSON.stringify(out));
    return json(out);
  } catch (e) {
    console.error(String(e));
    return json({ error: String(e) }, 500);
  }
});
