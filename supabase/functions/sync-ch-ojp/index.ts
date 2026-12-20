// GENERISANO iz source.mjs (bun build source.mjs --target=node --format=esm --external node:* --outfile index.ts) – ne menjati ručno.
// ../../../ingest/lib/util.mjs
var TZ = "Europe/Paris";
function tzOffsetMin(utcMs) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - utcMs) / 60000);
}
function gtfsToEpoch(dateStr, hms) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [h, mi, s = 0] = hms.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi, s);
  let off = tzOffsetMin(guess);
  off = tzOffsetMin(guess - off * 60000);
  return Math.round((guess - off * 60000) / 1000);
}

// ../../../ingest/lib/swiss-ojp.mjs
var OJP_URL = "https://api.opentransportdata.swiss/ojp20";
function stationKey(ref = "") {
  const s = String(ref);
  const m = /^ch:1:sloid:\d+/.exec(s) || /^\d{7}/.exec(s);
  if (!m)
    return null;
  return /^85\d{5}$/.test(m[0]) ? `ch:1:sloid:${Number(m[0].slice(2))}` : m[0];
}
function stopEventRequest(stationRef, atIso, nowIso, results = 8) {
  return `<?xml version="1.0" encoding="UTF-8"?><OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0"><OJPRequest><siri:ServiceRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><siri:RequestorRef>TrainPunctuality</siri:RequestorRef><OJPStopEventRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><Location><PlaceRef><siri:StopPointRef>${stationRef}</siri:StopPointRef></PlaceRef><DepArrTime>${atIso}</DepArrTime></Location><Params><IncludeAllRestrictedLines>true</IncludeAllRestrictedLines><NumberOfResults>${results}</NumberOfResults><StopEventType>both</StopEventType><IncludePreviousCalls>true</IncludePreviousCalls><IncludeOnwardCalls>true</IncludeOnwardCalls><UseRealtimeData>full</UseRealtimeData></Params></OJPStopEventRequest></siri:ServiceRequest></OJPRequest></OJP>`;
}
var tag = (xml, name) => {
  const m = new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml);
  return m ? m[1].trim() : null;
};
var block = (xml, name) => {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? m[1] : null;
};
var secs = (iso) => iso ? Math.round(Date.parse(iso) / 1000) : null;
function tripInfoRequest(journeyRef, day, nowIso) {
  return `<?xml version="1.0" encoding="UTF-8"?><OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0"><OJPRequest><siri:ServiceRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><siri:RequestorRef>TrainPunctuality</siri:RequestorRef><OJPTripInfoRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><JourneyRef>${journeyRef}</JourneyRef><OperatingDayRef>${day}</OperatingDayRef><Params><IncludeCalls>true</IncludeCalls><IncludeService>true</IncludeService><UseRealtimeData>full</UseRealtimeData></Params></OJPTripInfoRequest></siri:ServiceRequest></OJPRequest></OJP>`;
}
var guessJourneyRef = (number) => `ch:1:sjyid:100001:${number}-001`;
function parseOjp(xml) {
  const out = [];
  for (const [, res] of String(xml).matchAll(/<(?:StopEventResult|TripInfoResult)>([\s\S]*?)<\/(?:StopEventResult|TripInfoResult)>/g)) {
    const service = block(res, "Service") || "";
    const calls = [];
    for (const [, , c] of res.matchAll(/<(PreviousCall|ThisCall|OnwardCall)>([\s\S]*?)<\/\1>/g)) {
      const arr = block(c, "ServiceArrival") || "", dep = block(c, "ServiceDeparture") || "";
      calls.push({
        key: stationKey(tag(c, "siri:StopPointRef")),
        order: Number(tag(c, "Order")),
        arrPlan: secs(tag(arr, "TimetabledTime")),
        arrEst: secs(tag(arr, "EstimatedTime")),
        depPlan: secs(tag(dep, "TimetabledTime")),
        depEst: secs(tag(dep, "EstimatedTime")),
        skipped: tag(c, "NotServicedStop") === "true"
      });
    }
    calls.sort((a, b) => a.order - b.order);
    out.push({ number: tag(service, "TrainNumber"), day: tag(service, "OperatingDayRef") || tag(res, "OperatingDayRef"), ref: tag(service, "JourneyRef"), cancelled: tag(service, "Cancelled") === "true", calls });
  }
  return out;
}
function ojpUpdate(row, ev, nowSec) {
  const used = new Set;
  let delaySec = null, live = false;
  const d = [], plan = [];
  for (const s of row.stops) {
    const key = stationKey(s.id);
    const i = ev.calls.findIndex((c, j) => !used.has(j) && c.key === key);
    const c = i >= 0 ? ev.calls[i] : null;
    if (c)
      used.add(i);
    let skipped = false;
    if (c) {
      skipped = c.skipped;
      const v = c.arrEst != null && c.arrPlan != null ? c.arrEst - c.arrPlan : c.depEst != null && c.depPlan != null ? c.depEst - c.depPlan : null;
      if (v != null) {
        delaySec = v;
        live = true;
      }
    }
    d.push([Math.max(0, Math.round((delaySec ?? 0) / 60)), skipped]);
    plan.push(gtfsToEpoch(row.service_date, s.arr || s.dep));
  }
  if (!live && !ev.cancelled)
    return null;
  const cancelled = ev.cancelled || d.length > 0 && d.every(([, sk]) => sk);
  let delay = d.length ? d[d.length - 1][0] : 0;
  for (let i = 0;i < d.length; i++)
    if (!d[i][1] && plan[i] + d[i][0] * 60 >= nowSec) {
      delay = d[i][0];
      break;
    }
  return { id: row.id, delay_min: cancelled ? 0 : delay, cancelled, d };
}
function pickStation(row, nowSec) {
  const swiss = row.stops.map((s) => ({ s, key: stationKey(s.id), t: gtfsToEpoch(row.service_date, s.dep || s.arr) + (s.delay || 0) * 60 })).filter((x) => x.key?.startsWith("ch:"));
  if (!swiss.length)
    return null;
  const next = swiss.find((x) => x.t >= nowSec - 300) || swiss[swiss.length - 1];
  return { key: next.key, at: gtfsToEpoch(row.service_date, next.s.dep || next.s.arr) - 120 };
}

// source.mjs
var URL_ = Deno.env.get("SUPABASE_URL");
var KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
var OJP_KEY = Deno.env.get("SWISS_OJP_API_KEY") || "";
var MAX_CALLS = 40;
async function rpc(fn, args) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  if (!res.ok)
    throw new Error(`${fn} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
var json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
var calls = 0;
async function ojp(xml) {
  calls++;
  const res = await fetch(OJP_URL, { method: "POST", headers: { Authorization: `Bearer ${OJP_KEY}`, "Content-Type": "application/xml", "User-Agent": "TrainPunctuality/1.0 (+https://www.trainpunctuality.com)" }, body: xml });
  if (!res.ok)
    throw new Error(`ojp -> ${res.status}`);
  return parseOjp(await res.text());
}
async function run() {
  const t0 = Date.now();
  const rows = await rpc("rt_candidates_ojp", {});
  const now = Math.floor(Date.now() / 1000), nowIso = new Date().toISOString();
  const payload = [];
  let found = 0, guessed = 0, searched = 0, missing = 0, errors = 0;
  for (const r0 of rows) {
    if (calls >= MAX_CALLS - 1)
      break;
    const row = { ...r0, stops: (r0.stops || []).map(([seq, id, arr, dep, delay]) => ({ seq, id, arr, dep, delay })) };
    const day = String(row.service_date);
    const same = (e) => e.number === row.number && (!e.day || e.day === day);
    try {
      const known = String(row.rt_source || "").startsWith("ojp:") ? row.rt_source.slice(4) : null;
      let ev = (await ojp(tripInfoRequest(known || guessJourneyRef(row.number), day, nowIso))).find(same);
      if (ev && !known)
        guessed++;
      if (!ev) {
        const st = pickStation(row, now);
        if (st) {
          searched++;
          ev = (await ojp(stopEventRequest(st.key, new Date(st.at * 1000).toISOString(), nowIso, 12))).find(same);
        }
      }
      if (!ev) {
        missing++;
        continue;
      }
      found++;
      const u = ojpUpdate(row, ev, now);
      if (u)
        payload.push({ ...u, ref: ev.ref || known });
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
  if (!token || !await rpc("cron_token_ok", { t: token }))
    return json({ error: "forbidden" }, 403);
  if (!OJP_KEY)
    return json({ error: "SWISS_OJP_API_KEY is not set (Edge Functions → Secrets)" }, 500);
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
