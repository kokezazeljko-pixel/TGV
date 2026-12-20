// Supabase Edge funkcija za Poljsku (PKP PLK Open Railway Data, pdp-api.plk-sa.pl; ključ u Vault-u: plk_api_key):
//   ?kind=schedule  red vožnje PKP Intercity (EIP, EIC, IC, TLK, EC, EN…) za danas i sutra -> tabela trains (jednom dnevno)
//   ?kind=rt        kašnjenja (operations: kašnjenje u minutama po stanici, status X = otkazan), na nekoliko minuta
//   &dry=1          ništa ne upisuje, samo vraća brojke i primer (za proveru pre puštanja)
// Ograničenje ključa (Standard): 500 poziva na sat, 5.000 dnevno – rt troši 3–4 poziva po pokretanju.
// Zaštita: x-cron-token (Vault) kao kod ostalih funkcija.
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const API = "https://pdp-api.plk-sa.pl/api/v1";

async function rest(method: string, path: string, body?: unknown, extra: Record<string, string> = {}) {
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    method, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
const rpc = (fn: string, args: unknown) => rest("POST", `rpc/${fn}`, args);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Warsaw and Paris share a time zone
const localDate = (offsetDays = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + offsetDays * 86400000));

let apiKey = "";
async function plk(path: string) {
  if (!apiKey) apiKey = (await rpc("plk_key", {})) || "";
  if (!apiKey) throw new Error("plk_api_key is not in the Vault");
  const res = await fetch(`${API}${path}`, { headers: { "X-Api-Key": apiKey, Accept: "application/json" } });
  if (!res.ok) throw new Error(`plk ${path.split("?")[0]} -> ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// "EC/IC" -> "EC", "IC+" -> "IC", "EN/IC" -> "EN"; buses are never kept
const trainType = (sym: string) => { const t = String(sym || "").split("/")[0].replace("+", "").trim(); return /^(EIP|EIC|IC|TLK|EC|EN|MP|ICN|EX)$/.test(t) ? t : null; };
const hhmm = (t?: string) => (t || "").slice(0, 5);

async function schedule(dry: boolean) {
  const dates = [localDate(0), localDate(1)];
  const data = await plk(`/schedules?dateFrom=${dates[0]}&dateTo=${dates[1]}&carriersInclude=IC&fullRoute=true&dictionaries=true`);
  const st = data?.dictionaries?.stations || {};
  const rows: any[] = [], types: Record<string, number> = {};
  let skipped = 0;
  for (const r of data?.routes || []) {
    const type = trainType(r.commercialCategorySymbol);
    if (!type) { skipped++; continue; }
    const stops = (r.stations || [])
      .filter((s: any) => s.arrivalTime || s.departureTime)
      .sort((a: any, b: any) => a.orderNumber - b.orderNumber)
      .map((s: any) => {
        const d = st[s.stationId] || {};
        const pf = s.departurePlatform || s.arrivalPlatform;
        return { id: String(s.stationId), seq: s.orderNumber, name: d.name || String(s.stationId), arr: s.arrivalTime || null, dep: s.departureTime || null,
          time: hhmm(s.departureTime || s.arrivalTime), delay: 0, skipped: false, ...(d.latitude ? { lat: d.latitude, lon: d.longitude } : {}), ...(pf ? { pf: String(pf) } : {}) };
      });
    if (stops.length < 2) { skipped++; continue; }
    const first = stops[0], last = stops[stops.length - 1];
    for (const d of r.operatingDates || []) {
      const day = String(d).slice(0, 10);
      if (!dates.includes(day)) continue;
      types[type] = (types[type] || 0) + 1;
      rows.push({ id: `${day}_pl_${r.orderId}`, trip_id: `${r.scheduleId}:${r.orderId}`, service_date: day, country: "pl", number: String(r.nationalNumber || r.orderId), type,
        origin: first.name, destination: last.name, dep: hhmm(first.dep || first.arr), arr: hhmm(last.arr || last.dep), stops });
    }
  }
  if (dry) return { kind: "schedule", dry: true, dates, trains: rows.length, skipped, types, example: rows[0] && { ...rows[0], stops: rows[0].stops.slice(0, 3) } };
  if (!rows.length) throw new Error("no trains found – nothing changed");
  for (let i = 0; i < rows.length; i += 400) await rest("POST", "trains?on_conflict=id", rows.slice(i, i + 400), { Prefer: "resolution=merge-duplicates,return=minimal" });
  // a day the answer does not cover keeps its trains; for the others, rows that are no longer in the timetable go
  const fresh = new Set(rows.map((r) => r.id));
  let removed = 0;
  for (const d of dates) {
    if (!rows.some((r) => r.service_date === d)) continue;
    const old = await rest("GET", `trains?select=id&country=eq.pl&service_date=eq.${d}&rt_updated_at=is.null&limit=5000`);
    const stale = old.map((r: any) => r.id).filter((id: string) => !fresh.has(id));
    for (let i = 0; i < stale.length; i += 80) {
      await rest("DELETE", `trains?id=in.(${encodeURIComponent(stale.slice(i, i + 80).map((id: string) => `"${id}"`).join(","))})`, null, { Prefer: "return=minimal" });
      removed += Math.min(80, stale.length - i);
    }
  }
  await rest("DELETE", `trains?country=eq.pl&service_date=lt.${localDate(-8)}`, null, { Prefer: "return=minimal" }); // 7 days of history
  return { kind: "schedule", dates, trains: rows.length, skipped, removed, types };
}

// minutes since the train's service day began, from "YYYY-MM-DDTHH:MM:SS" (local, no offset) or "HH:MM:SS"
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

async function realtime(dry: boolean) {
  const t0 = Date.now();
  const rows: any[] = await rpc("rt_candidates", { p_country: "pl" });
  const byId = new Map(rows.map((r: any) => [r.id, r]));
  const ops: any[] = [];
  let calls = 0;
  for (let page = 1; page <= 8; page++) {
    const res = await plk(`/operations?carriersInclude=IC&withPlanned=true&fullRoutes=true&pageSize=500&page=${page}`);
    calls++;
    ops.push(...(res?.trains || []));
    if (!res?.pagination?.hasNextPage) break;
  }
  const now = new Date();
  const nowParts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Warsaw", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(now).map((p) => [p.type, p.value]));
  const today = `${nowParts.year}-${nowParts.month}-${nowParts.day}`, nowMin = +nowParts.hour * 60 + +nowParts.minute;
  const updates: any[] = [];
  let cancelled = 0;
  for (const op of ops) {
    const row = byId.get(`${String(op.operatingDate).slice(0, 10)}_pl_${op.orderId}`);
    if (!row) continue;
    const stops = (row.stops || []).map(([seq, id, arr, dep]: any[]) => ({ seq, id, arr, dep }));
    const bySeq = new Map(), bySt = new Map();
    for (const s of op.stations || []) { bySeq.set(s.plannedSequenceNumber, s); if (!bySt.has(String(s.stationId))) bySt.set(String(s.stationId), s); }
    let carry: number | null = null, any = false;
    const d = stops.map((s: any, i: number) => {
      const o = bySeq.get(s.seq) || bySt.get(String(s.id));
      // PLK leaves out the delay field when the train is on time; then the actual time (if there is one) says it
      const late = (a?: string, p?: string) => (a && p ? (Date.parse(a) - Date.parse(p)) / 60000 : null);
      const arrD = o ? o.arrivalDelayMinutes ?? late(o.actualArrival, o.plannedArrival) : null;
      const depD = o ? o.departureDelayMinutes ?? late(o.actualDeparture, o.plannedDeparture) : null;
      const v = o ? (i === stops.length - 1 ? (arrD ?? depD) : (depD ?? arrD)) : null;
      if (v != null) { carry = Math.max(0, Math.round(v)); any = true; }
      return [carry ?? 0, false];
    });
    const isX = op.trainStatus === "X";
    if (!any && !isX) continue;
    if (isX) cancelled++;
    // the delay now: at the first stop not yet reached (scheduled time + delay), else at the last
    const dayShift = row.service_date < today ? 1440 : row.service_date > today ? -1440 : 0;
    let delay = d.length ? d[d.length - 1][0] : 0, prev = -1, add = 0;
    for (let i = 0; i < stops.length; i++) {
      const t = stops[i].arr || stops[i].dep;
      if (!t) continue;
      let m = toMin(t);
      if (prev >= 0 && m + add < prev - 120) add += 1440;
      m += add; prev = m;
      if (m + d[i][0] >= nowMin + dayShift) { delay = d[i][0]; break; }
    }
    updates.push({ id: row.id, delay_min: isX ? 0 : delay, cancelled: isX, d });
  }
  if (dry) return { kind: "rt", dry: true, candidates: rows.length, opsTrains: ops.length, calls, matched: updates.length, cancelled, example: updates[0] };
  let written = 0;
  for (let i = 0; i < updates.length; i += 400) written += await rpc("apply_rt_delays", { payload: updates.slice(i, i + 400) });
  return { kind: "rt", candidates: rows.length, opsTrains: ops.length, calls, matched: updates.length, cancelled, written, ms: Date.now() - t0 };
}

Deno.serve(async (req) => {
  const token = req.headers.get("x-cron-token") || "";
  if (!token || !(await rpc("cron_token_ok", { t: token }))) return json({ error: "forbidden" }, 403);
  try {
    const q = new URL(req.url).searchParams;
    const dry = q.get("dry") === "1";
    const out = q.get("kind") === "schedule" ? await schedule(dry) : await realtime(dry);
    console.log(JSON.stringify(out));
    return json(out);
  } catch (e) {
    console.error(String(e));
    return json({ error: String(e) }, 500);
  }
});
