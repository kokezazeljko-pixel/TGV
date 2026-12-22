// Denmark, live times (SIRI-ET, Vejdirektoratets Dataudveksleren, dataset "Realtime data for DSB"): messages wait up to 30 minutes in
// an Azure Service Bus subscription. This takes them all (receive and delete) and merges the latest times per train and stop into
// public.dk_live, then writes delays, skipped stops and platforms to trains (live.mjs, dk_rt_rows, apply_rt_delays).
// Guard: x-cron-token (Vault). Password of the service account: Vault dk_siri_key; it is never returned or logged.
import { dkUpdate } from "./live.mjs";
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TENANT = "f1044067-8c60-4022-98d8-69306c5f7238", CLIENT = "0a16c425-734e-4442-8f46-9be9a7566567";
const NS = "https://sb-duvproddistribution.servicebus.windows.net";
const SUB = "t-distribution-785/subscriptions/b1202a74-6338-447c-81f5-d74abe4a6339";
const KEEP = /^(IC|ICL|ECE|EC|RJ|EN|NJ)$/;
async function rpc(fn: string, args: unknown) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} -> ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const tag = (x: string, t: string) => x.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1] ?? null;
Deno.serve(async (req) => {
  const t = req.headers.get("x-cron-token") || "";
  if (!t || !(await rpc("cron_token_ok", { t }))) return json({ error: "forbidden" }, 403);
  try {
    const secret = await rpc("dk_siri_key", {});
    const tr = await fetch(`https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: CLIENT, client_secret: secret, scope: "https://servicebus.azure.net/.default" }) });
    const tj = await tr.json();
    if (!tj.access_token) throw new Error(`token ${tr.status} ${tj.error} ${tj.error_codes}`);
    const t0 = Date.now(), msgs: { seq: number; x: string }[] = [], status: Record<string, number> = {};
    const worker = async () => {
      while (Date.now() - t0 < 40000) {
        const r = await fetch(`${NS}/${SUB}/messages/head?timeout=1`, { method: "DELETE", headers: { Authorization: `Bearer ${tj.access_token}` } });
        const x = await r.text(); status[r.status] = (status[r.status] || 0) + 1;
        if (r.status !== 200) return;
        msgs.push({ seq: JSON.parse(r.headers.get("brokerproperties") || "{}").SequenceNumber || 0, x });
      }
    };
    await Promise.all(Array.from({ length: 10 }, worker));
    msgs.sort((a, b) => a.seq - b.seq);
    const out = new Map<string, any>(); let journeys = 0;
    for (const { x } of msgs) for (const m of x.matchAll(/<EstimatedVehicleJourney>(.*?)<\/EstimatedVehicleJourney>/gs)) {
      const j = m[1], name = tag(j, "PublishedLineName") || "", kind = name.replace(/\s*\d+$/, ""), number = tag(j, "TrainNumberRef") || name.match(/\d+$/)?.[0], day = tag(j, "DataFrameRef");
      journeys++;
      if (!KEEP.test(kind) || !number || !/^\d{4}-\d\d-\d\d$/.test(day || "")) continue;
      const k = `${day}|${kind}|${number}`, old = out.get(k);
      const calls: Record<string, any> = { ...(old?.calls || {}) };
      for (const c of j.matchAll(/<(Recorded|Estimated)Call>(.*?)<\/\1Call>/gs)) {
        const s = tag(c[2], "StopPointRef"); if (!s) continue;
        const o: Record<string, string> = {};
        for (const f of c[2].matchAll(/<(\w+)>([^<]*)<\/\1>/g)) if (!/^(StopPointRef|StopPointName|PredictionInaccurate)$/.test(f[1])) o[f[1]] = f[2];
        if (c[1] === "Recorded") o.rec = "1"; else o.Cancellation ??= "false"; // a stop can be put back into service
        calls[s] = { ...(calls[s] || {}), ...o };
      }
      out.set(k, { service_date: day, number, kind, calls, cancelled: /<Cancellation>\s*true/i.test(j), raw: null, raw_cancel: null, msgs: (old?.msgs || 0) + 1 });
    }
    const merged = out.size ? await rpc("dk_live_merge", { payload: [...out.values()] }) : 0;
    // Copenhagen's date and minute of the day
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Copenhagen", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const rows = await rpc("dk_rt_rows", {});
    const updates = rows.map((x: any) => dkUpdate(x, `${p.year}-${p.month}-${p.day}`, +p.hour * 60 + +p.minute)).filter(Boolean);
    const written = updates.length ? await rpc("apply_rt_delays", { payload: updates }) : 0;
    const res = { candidates: rows.length, matched: updates.length, written, msgs: msgs.length, journeys, trains: out.size, merged, status, ms: Date.now() - t0 };
    console.log(JSON.stringify(res));
    return json(res);
  } catch (e) { console.error(String(e)); return json({ error: String(e) }, 500); }
});
