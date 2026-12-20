// Switzerland: live times from OJP 2.0 (opentransportdata.swiss) for the trains the Swiss GTFS-RT feed leaves out.
// The feed has no entry at all for some cross-border lines (IR 75 Konstanz–Luzern, IC Singen–Zürich; checked
// 20.12.2026), so ~55 trains a day had only their timetable. OJP's StopEventRequest at one Swiss station of the train
// returns the whole run (previous and onward calls) with timetabled and estimated times.
// Free plan: 20 000 calls a day, 50 a minute; key in the Edge Function secret SWISS_OJP_API_KEY.
import { gtfsToEpoch } from "./util.mjs";

export const OJP_URL = "https://api.opentransportdata.swiss/ojp20";

// the station a stop belongs to: "ch:1:sloid:6131:2:2" -> "ch:1:sloid:6131", "8014586_gen:missingSLOID_pf:2" -> "8014586"
export function stationKey(ref = "") {
  const s = String(ref);
  const m = /^ch:1:sloid:\d+/.exec(s) || /^\d{7}/.exec(s);
  if (!m) return null;
  // a Swiss UIC number (85xxxxx) is the same station as its SLOID
  return /^85\d{5}$/.test(m[0]) ? `ch:1:sloid:${Number(m[0].slice(2))}` : m[0];
}

export function stopEventRequest(stationRef, atIso, nowIso, results = 8) {
  return `<?xml version="1.0" encoding="UTF-8"?><OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0"><OJPRequest><siri:ServiceRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><siri:RequestorRef>TrainPunctuality</siri:RequestorRef><OJPStopEventRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><Location><PlaceRef><siri:StopPointRef>${stationRef}</siri:StopPointRef></PlaceRef><DepArrTime>${atIso}</DepArrTime></Location><Params><IncludeAllRestrictedLines>true</IncludeAllRestrictedLines><NumberOfResults>${results}</NumberOfResults><StopEventType>both</StopEventType><IncludePreviousCalls>true</IncludePreviousCalls><IncludeOnwardCalls>true</IncludeOnwardCalls><UseRealtimeData>full</UseRealtimeData></Params></OJPStopEventRequest></siri:ServiceRequest></OJPRequest></OJP>`;
}

const tag = (xml, name) => { const m = new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml); return m ? m[1].trim() : null; };
const block = (xml, name) => { const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml); return m ? m[1] : null; };
const secs = (iso) => (iso ? Math.round(Date.parse(iso) / 1000) : null);

export function tripInfoRequest(journeyRef, day, nowIso) {
  return `<?xml version="1.0" encoding="UTF-8"?><OJP xmlns="http://www.vdv.de/ojp" xmlns:siri="http://www.siri.org.uk/siri" version="2.0"><OJPRequest><siri:ServiceRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><siri:RequestorRef>TrainPunctuality</siri:RequestorRef><OJPTripInfoRequest><siri:RequestTimestamp>${nowIso}</siri:RequestTimestamp><JourneyRef>${journeyRef}</JourneyRef><OperatingDayRef>${day}</OperatingDayRef><Params><IncludeCalls>true</IncludeCalls><IncludeService>true</IncludeService><UseRealtimeData>full</UseRealtimeData></Params></OJPTripInfoRequest></siri:ServiceRequest></OJPRequest></OJP>`;
}
// SBB trains usually have this journey ref (IR 2118: "ch:1:sjyid:100001:2118-001"); others are found with a StopEventRequest
export const guessJourneyRef = (number) => `ch:1:sjyid:100001:${number}-001`;

// OJP answer (StopEventRequest or TripInfoRequest) -> [{ number, day, ref, cancelled, calls: [{ key, arrPlan, arrEst, depPlan, depEst, skipped }] }]
export function parseOjp(xml) {
  const out = [];
  for (const [, res] of String(xml).matchAll(/<(?:StopEventResult|TripInfoResult)>([\s\S]*?)<\/(?:StopEventResult|TripInfoResult)>/g)) {
    const service = block(res, "Service") || "";
    const calls = [];
    for (const [, , c] of res.matchAll(/<(PreviousCall|ThisCall|OnwardCall)>([\s\S]*?)<\/\1>/g)) {
      const arr = block(c, "ServiceArrival") || "", dep = block(c, "ServiceDeparture") || "";
      calls.push({
        key: stationKey(tag(c, "siri:StopPointRef")),
        order: Number(tag(c, "Order")),
        arrPlan: secs(tag(arr, "TimetabledTime")), arrEst: secs(tag(arr, "EstimatedTime")),
        depPlan: secs(tag(dep, "TimetabledTime")), depEst: secs(tag(dep, "EstimatedTime")),
        skipped: tag(c, "NotServicedStop") === "true",
      });
    }
    calls.sort((a, b) => a.order - b.order);
    out.push({ number: tag(service, "TrainNumber"), day: tag(service, "OperatingDayRef") || tag(res, "OperatingDayRef"), ref: tag(service, "JourneyRef"), cancelled: tag(service, "Cancelled") === "true", calls });
  }
  return out;
}

// our train ({ id, number, service_date, stops: [{ id, arr, dep }] }) + its OJP run -> payload row for apply_rt_delays,
// or null when OJP has no live time for it. Stops OJP doesn't give a live time for keep the last known delay.
export function ojpUpdate(row, ev, nowSec) {
  const used = new Set();
  let delaySec = null, live = false;
  const d = [], plan = [];
  for (const s of row.stops) {
    const key = stationKey(s.id);
    const i = ev.calls.findIndex((c, j) => !used.has(j) && c.key === key);
    const c = i >= 0 ? ev.calls[i] : null;
    if (c) used.add(i);
    let skipped = false;
    if (c) {
      skipped = c.skipped;
      const v = c.arrEst != null && c.arrPlan != null ? c.arrEst - c.arrPlan : c.depEst != null && c.depPlan != null ? c.depEst - c.depPlan : null;
      if (v != null) { delaySec = v; live = true; }
    }
    d.push([Math.max(0, Math.round((delaySec ?? 0) / 60)), skipped]);
    plan.push(gtfsToEpoch(row.service_date, s.arr || s.dep));
  }
  if (!live && !ev.cancelled) return null;
  const cancelled = ev.cancelled || (d.length > 0 && d.every(([, sk]) => sk));
  // the delay shown for the train: at its next stop, or at the last one once it has arrived
  let delay = d.length ? d[d.length - 1][0] : 0;
  for (let i = 0; i < d.length; i++) if (!d[i][1] && plan[i] + d[i][0] * 60 >= nowSec) { delay = d[i][0]; break; }
  return { id: row.id, delay_min: cancelled ? 0 : delay, cancelled, d };
}

// the Swiss station to ask about: the train's next Swiss stop (by timetable + known delay), else its last Swiss stop
export function pickStation(row, nowSec) {
  const swiss = row.stops.map((s) => ({ s, key: stationKey(s.id), t: gtfsToEpoch(row.service_date, s.dep || s.arr) + (s.delay || 0) * 60 })).filter((x) => x.key?.startsWith("ch:"));
  if (!swiss.length) return null;
  const next = swiss.find((x) => x.t >= nowSec - 300) || swiss[swiss.length - 1];
  return { key: next.key, at: gtfsToEpoch(row.service_date, next.s.dep || next.s.arr) - 120 };
}
