// Test obe skripte na probnim podacima: node ingest/test/run.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "peron-"));
const DATE = "2026-10-03";
const now = execFileSync("python3", [join(here, "make-fixtures.py"), dir, DATE]).toString().trim().split(" ")[1];

const run = (script, extra) => console.log(execFileSync("node", [join(here, "..", script)], { env: { ...process.env, DRY_RUN: "1", ...extra } }).toString());

run("sync-schedule.mjs", { GTFS_FILE: join(dir, "gtfs.zip"), TODAY: DATE, DAYS: "1", OUT_FILE: join(dir, "trains.json") });
const trains = JSON.parse(readFileSync(join(dir, "trains.json"), "utf8"));
assert.equal(trains.length, 2, "TER, šatl i autobusi (route_type 3, \"R\" u trip_id) moraju biti izbačeni, ostaju TGV INOUI i OUIGO");
assert.ok(!trains.some((t) => ["68123", "69001"].includes(t.number)), "SNCF autobus pod imenom TGV INOUI nikad nije voz");
const t1 = trains.find((t) => t.number === "6611");
assert.equal(t1.type, "TGV INOUI");
assert.equal(t1.origin, "Paris Gare de Lyon");
assert.equal(t1.stops[2].name, "Aix-en-Provence, TGV");
assert.equal(t1.dep, "11:37");
assert.equal(t1.stops[0].lat, 48.84); assert.equal(t1.stops[0].lon, 2.37);
assert.equal(t1.arr, "15:16");
const t2 = trains.find((t) => t.number === "7639");
assert.equal(t2.type, "OUIGO", "broj voza iz trip_headsign kad nema trip_short_name");

run("sync-realtime.mjs", { RT_FILE: join(dir, "feed.pb"), TRAINS_FILE: join(dir, "trains.json"), NOW: now, OUT_FILE: join(dir, "updates.json") });
const ups = JSON.parse(readFileSync(join(dir, "updates.json"), "utf8"));
const u1 = ups.find((u) => u.id.endsWith("006611F01"));
assert.deepEqual(u1.stops.map((s) => s.delay), [0, 12, 12, 19], "kašnjenja po stanicama");
assert.equal(u1.delay_min, 12, "u 14:00 sledeća stanica je Aix (+12)");
assert.equal(u1.cancelled, false);
const u2 = ups.find((u) => u.id.endsWith("007639F02"));
assert.equal(u2.cancelled, true);
assert.equal(ups.length, 2, "nepoznat voz se preskače");
// ---- Švajcarska
run("sync-schedule.mjs", { COUNTRY: "ch", GTFS_FILE: join(dir, "gtfs-ch.zip"), TODAY: DATE, DAYS: "1", OUT_FILE: join(dir, "trains-ch.json") });
const ch = JSON.parse(readFileSync(join(dir, "trains-ch.json"), "utf8"));
assert.deepEqual(ch.map((t) => t.type).sort(), ["IC", "TGV Lyria"], "samo IC i TGV, bez S-Bahna, RE i autobusa");
assert.ok(!ch.some((t) => t.number === "6805"), "francuski TGV bez švajcarske stanice (Lyon–Nica) se izbacuje");
const ic = ch.find((t) => t.number === "717");
assert.equal(ic.country, "ch");
assert.ok(ic.id.includes("_ch_"), "id sa oznakom zemlje");
assert.equal(ic.origin, "Genève"); assert.equal(ic.destination, "St. Gallen");
assert.equal(ic.dep, "10:02"); assert.equal(ic.arr, "13:58");
assert.equal(ic.stops[3].lat, 47.3781);
run("sync-realtime.mjs", { COUNTRY: "ch", RT_FILE: join(dir, "feed-ch.pb"), TRAINS_FILE: join(dir, "trains-ch.json"), NOW: now, OUT_FILE: join(dir, "updates-ch.json") });
const upch = JSON.parse(readFileSync(join(dir, "updates-ch.json"), "utf8"));
assert.equal(upch.length, 1, "S-Bahn iz feeda se preskače");
assert.deepEqual(upch[0].stops.map((s) => s.delay), [0, 0, 4, 4, 4], "kašnjenje od Berna dalje");

// Zvanična obaveštenja (Service Alerts)
{
  const { decodeFeed } = await import("../lib/gtfs-rt.mjs");
  const { alertRows, alertStats } = await import("../lib/alerts.mjs");
  const feedA = decodeFeed(readFileSync(join(dir, "alerts.pb")));
  assert.deepEqual(alertStats(feedA), { alerts: 3, withTrip: 2, withRoute: 1, withStop: 0 });
  const rowsA = alertRows(feedA, "fr", Number(now));
  assert.equal(rowsA.length, 1, "samo aktuelno obaveštenje vezano za voz");
  assert.equal(rowsA[0].header, "Train retardé");
  assert.equal(rowsA[0].description, "Panne de signalisation à Mâcon");
  assert.deepEqual(rowsA[0].trip_ids, ["OCESN006611F01"]);
  assert.equal(rowsA[0].orig_lang, "fr", "SNCF obaveštenje je na francuskom");
  assert.deepEqual(rowsA[0].header_tr, { fr: "Train retardé", en: "Train retardé (en)" }, "čuvaju se svi jezici iz feeda");
}
// ---- Belgija
run("sync-schedule.mjs", { COUNTRY: "be", GTFS_FILE: join(dir, "gtfs-be.zip"), TODAY: DATE, DAYS: "1", OUT_FILE: join(dir, "trains-be.json") });
const be = JSON.parse(readFileSync(join(dir, "trains-be.json"), "utf8"));
assert.deepEqual(be.map((t) => t.number).sort(), ["1530", "2017", "2021", "9233"], "IC i EC sa belgijskom stanicom; bez L, autobusa i EC samo kroz Holandiju");
const b1 = be.find((t) => t.number === "2017");
assert.equal(b1.country, "be"); assert.equal(b1.type, "IC");
assert.ok(b1.id.includes("_be_88____:007::8821006"), "kraći id bez gt:nmbssncb:");
assert.equal(b1.origin, "Antwerpen-Centraal", "Flandrija: holandski naziv");
assert.equal(b1.stops[1].name, "Bruxelles-Midi / Brussel-Zuid", "Brisel: oba jezika");
assert.equal(b1.destination, "Namur", "Valonija: francuski naziv");
assert.equal(be.find((t) => t.number === "1530").destination, "Leuven");
assert.equal(be.find((t) => t.number === "9233").type, "EC");
assert.deepEqual(b1.stops.map((s) => s.pf), ["3", "14", "2"], "peroni iz stop_id");
{
  const { platformOf } = await import("../lib/util.mjs");
  const { detectType, productFromStopId } = await import("../lib/util.mjs");
  assert.equal(detectType(productFromStopId("StopPoint:OCEINTERCITES-87592006")), "Intercités");
  assert.equal(detectType(productFromStopId("StopPoint:OCEINTERCITES de nuit-87547000")), "Night train", "Intercités de nuit = noćni voz");
  assert.equal(detectType(productFromStopId("StopPoint:OCETGV INOUI-87686006")), "TGV INOUI");
  assert.equal(platformOf("ch:1:sloid:3000:31:31", "31"), "31");
  assert.equal(platformOf("ch:1:sloid:3000:7:13", "13AB"), "13AB");
  assert.equal(platformOf("gs:nmbssncb:8881000_BUS", "BUS"), null, "autobus nije peron");
  assert.equal(platformOf("8503000:0:7"), "7");
  assert.equal(platformOf("StopPoint:OCETGV INOUI-87686006"), null, "SNCF bez perona");
}
run("sync-realtime.mjs", { COUNTRY: "be", RT_FILE: join(dir, "feed-be.json"), TRAINS_FILE: join(dir, "trains-be.json"), NOW: now, OUT_FILE: join(dir, "updates-be.json") });
const upbe = JSON.parse(readFileSync(join(dir, "updates-be.json"), "utf8"));
const ub1 = upbe.find((u) => u.id === b1.id);
assert.deepEqual(ub1.stops.map((s) => s.delay), [0, 5, 5], "kašnjenje od Brisela (po rednom broju, i kad se peron promeni)");
assert.equal(ub1.delay_min, 5);
assert.equal(ub1.stops[1].apf, "12", "promena perona u Briselu (14 -> 12)");
assert.equal(ub1.stops[0].apf, undefined, "bez promene na polaznoj stanici");
const ub2 = upbe.find((u) => u.id.endsWith(":1330:20260101:1"));
assert.ok(ub2 && ub2.delay_min === 0, "voz koji vozi a nema ga u feedu je tačan");
assert.equal(upbe.length, 2, "voz koji još nije krenuo (16:00) i EC u 15:00 se ne diraju");
{
  const { feedFromJson, belgianAlertRows } = await import("../lib/belgium.mjs");
  const fb = feedFromJson(JSON.parse(readFileSync(join(dir, "alerts-be.json"), "utf8")));
  const rb = belgianAlertRows(fb, Number(now));
  assert.equal(rb.length, 1, "isteklo obaveštenje se preskače");
  assert.deepEqual(rb[0].stations.sort(), ["hoei", "huy", "namen", "namur"]);
  assert.equal(rb[0].need, 2, "dve stanice u naslovu -> voz mora da staje na obe");
  assert.equal(rb[0].header_tr.nl, "Namen - Hoei: Geen treinen");
  assert.equal(rb[0].header, "Namur - Huy : Aucun train");
  assert.equal(rb[0].id, "h" + rb[0].id.slice(1), "stalni id");
  const again = belgianAlertRows(feedFromJson(JSON.parse(readFileSync(join(dir, "alerts-be.json"), "utf8").replace("rs:nmbssncb:a1", "rs:nmbssncb:zz9"))), Number(now));
  assert.equal(again[0].id, rb[0].id, "isto obaveštenje pod novim SNCB brojem dobija isti id");
  const { stableId } = await import("../lib/belgium.mjs");
  assert.equal(stableId({ url: [{ lang: "fr", text: "http://www.belgianrail.be/jp/nmbs-realtime/help.exe/fr?tpl=x&messageID=113828&channelFilter=y" }] }), "msg113828");
  const { worksDays } = await import("../lib/belgium.mjs");
  assert.deepEqual(worksDays("During the weekend of 10-11/10 Infrabel is working", "2026-10-04"), ["2026-10-10", "2026-10-11"]);
  assert.deepEqual(worksDays("weekends of 3-4, 17-18 and 24-25/10", "2026-10-04"), ["2026-10-03", "2026-10-04", "2026-10-17", "2026-10-18", "2026-10-24", "2026-10-25"]);
  assert.equal(worksDays("Every day, from 31/10 to 6/11", "2026-10-04").length, 7);
  assert.ok(!worksDays("On weekdays from 12 to 22/10", "2026-10-04").includes("2026-10-17"), "radni dani bez vikenda");
  assert.equal(worksDays("Pas de date", "2026-10-04"), null);
  // radovi bez datuma u feedu: prikazuju se samo dana koji piše u tekstu
  const works = (id, en) => ({ id, alert: { activePeriods: [], informed: [], cause: 10, header: [{ lang: "fr", text: "Mons - Soignies" }], description: [{ lang: "en", text: en }] } });
  const today = new Date(Number(now) * 1000).toLocaleDateString("en-CA", { timeZone: "Europe/Brussels" });
  const [y, m, d] = today.split("-").map(Number);
  const rw = belgianAlertRows({ entities: [works("w1", `Works on ${d}/${m}.`), works("w2", "Works on 1/1 and 2/1."), works("w3", "Works.")] }, Number(now), today);
  assert.deepEqual(rw.map((r) => r.description_tr.en), [`Works on ${d}/${m}.`], "samo radovi danas/sutra; bez datuma se ne prikazuju");
}
// ---- Holandija
run("sync-schedule.mjs", { COUNTRY: "nl", GTFS_FILE: join(dir, "gtfs-nl.zip"), TODAY: DATE, DAYS: "1", OUT_FILE: join(dir, "trains-nl.json") });
const nl = JSON.parse(readFileSync(join(dir, "trains-nl.json"), "utf8"));
assert.deepEqual(nl.map((t) => `${t.type} ${t.number}`).sort(), ["IC 2835", "ICD 1100", "ICE 123"], "NS IC, IC direct i ICE; bez Sprintera, Arrive i autobusa");
const n1 = nl.find((t) => t.number === "2835");
assert.equal(n1.country, "nl"); assert.ok(n1.id.endsWith("_nl_260620735"));
assert.equal(n1.origin, "Rotterdam Centraal"); assert.equal(n1.destination, "Utrecht Centraal");
assert.deepEqual(n1.stops.map((s) => s.pf), ["9", "3", "11"], "peroni iz platform_code");
assert.deepEqual(n1.stops.map((s) => s.st), ["rtd", "gd", "ut"], "šifre stanica iz zone_id");
const n2 = nl.find((t) => t.number === "123");
assert.equal(n2.stops[0].pf, "10A"); assert.equal(n2.stops[3].pf, undefined); assert.equal(n2.stops[3].st, undefined, "nemačka stanica bez šifre");
{
  const { detectDutchType } = await import("../lib/netherlands.mjs");
  assert.equal(detectDutchType({ agency_id: "IFF:NS_INT", route_short_name: "Eurostar", route_type: "2" }), "Eurostar");
  assert.equal(detectDutchType({ agency_id: "IFF:NS_INT", route_short_name: "Nightjet", route_type: "2" }), "Night train");
  assert.equal(detectDutchType({ agency_id: "IFF:GV", route_short_name: "GoVolta", route_type: "2" }), "GoVolta");
  assert.equal(detectDutchType({ agency_id: "ARR", route_short_name: "Sprinter", route_type: "2" }), null);
  assert.equal(detectDutchType({ agency_id: "IFF:NS_INT", route_short_name: "Eurocity Direct", route_type: "2" }), "ECD");
  assert.equal(detectDutchType({ agency_id: "IFF:NS", route_short_name: "Drempelvrije bus", route_type: "2" }), null);
  assert.equal(detectDutchType({ agency_id: "IFF:BLAUWNET_K", route_short_name: "Intercity IC23", route_type: "2" }), "IC");
  // agency ids since November 2026
  assert.equal(detectDutchType({ agency_id: "NS", route_short_name: "Intercity", route_type: "2" }), "IC");
  assert.equal(detectDutchType({ agency_id: "NS", route_short_name: "Sprinter", route_type: "2" }), null);
  assert.equal(detectDutchType({ agency_id: "NSI", route_short_name: "EuroCity", route_type: "2" }), "EC");
  assert.equal(detectDutchType({ agency_id: "BN", route_short_name: "IC23", route_type: "2" }), "IC");
  assert.equal(detectDutchType({ agency_id: "BN", route_short_name: "RS23", route_type: "2" }), null);
}
run("sync-realtime.mjs", { COUNTRY: "nl", RT_FILE: join(dir, "feed-nl.pb"), TRAINS_FILE: join(dir, "trains-nl.json"), NOW: now, OUT_FILE: join(dir, "updates-nl.json") });
const upnl = JSON.parse(readFileSync(join(dir, "updates-nl.json"), "utf8"));
assert.equal(upnl.length, 2, "ICD koji nije u feedu i nepoznat voz se ne diraju");
const un1 = upnl.find((u) => u.id === n1.id);
assert.deepEqual(un1.stops.map((s) => s.delay), [2, 5, 6], "kašnjenje po stanicama, dolazak (bez rednog broja, i kad se peron promeni)");
assert.equal(un1.delay_min, 6, "u 14:00 sledeća stanica je Utrecht");
assert.equal(un1.stops[2].apf, "12", "promena perona u Utrechtu (11 -> 12) iz OVapi dodatka");
assert.equal(un1.stops[0].apf, undefined);
assert.ok(!un1.stops.some((s) => s.skipped), "prolazna tačka koja nije u redu vožnje ne otkazuje stanicu");
assert.equal(upnl.find((u) => u.id === n2.id).cancelled, true, "otkazan ICE");
// ---- Luksemburg
run("sync-schedule.mjs", { COUNTRY: "lu", GTFS_FILE: join(dir, "gtfs-lu.zip"), TODAY: DATE, DAYS: "1", OUT_FILE: join(dir, "trains-lu.json") });
const lux = JSON.parse(readFileSync(join(dir, "trains-lu.json"), "utf8"));
assert.deepEqual(lux.map((t) => `${t.type} ${t.number}`).sort(), ["RE 3234", "TGV 2800"], "RE i TGV; bez RB, autobusa i TER-a samo kroz Francusku");
const l1 = lux.find((t) => t.number === "3234");
assert.equal(l1.country, "lu"); assert.ok(l1.id.endsWith("_lu_100"));
assert.equal(l1.origin, "Luxembourg"); assert.equal(l1.destination, "Troisvierges");
assert.equal(l1.stops[1].name, "Ettelbruck"); assert.equal(l1.dep, "13:20"); assert.equal(l1.stops[1].lat, 49.848);
assert.equal(lux.find((t) => t.number === "2800").origin, "Metz-Ville");
{
  // mobiliteit.lu sent RE 5122 with the next day's rtDate (9.10.2026): it must be +10 min, not +1450
  const { parseLuxBoard } = await import("../lib/luxembourg.mjs");
  const [b] = parseLuxBoard({ Departure: [{ ProductAtStop: { num: "5122" }, date: "2026-10-09", time: "18:54:00", rtDate: "2026-10-10", rtTime: "19:04:00" }] }, "180703009");
  assert.equal((Date.parse(b.ct) - Date.parse(b.pt)) / 60000, 10, "pogrešan datum uživo -> najbliže planu");
  const [m] = parseLuxBoard({ Departure: [{ ProductAtStop: { num: "1" }, date: "2026-10-09", time: "23:55:00", rtTime: "00:05:00" }] }, "1");
  assert.equal((Date.parse(m.ct) - Date.parse(m.pt)) / 60000, 10, "kašnjenje preko ponoći bez rtDate");
  const [z] = parseLuxBoard({ Departure: [{ ProductAtStop: { num: "2" }, date: "2026-10-09", time: "23:55:00", rtDate: "2026-10-10", rtTime: "00:05:00" }] }, "1");
  assert.equal((Date.parse(z.ct) - Date.parse(z.pt)) / 60000, 10, "kašnjenje preko ponoći sa rtDate");
}
// ---- Španija
{
  const { buildSpanishSchedule, esTrainKey, esStopName } = await import("../lib/spain.mjs");
  const { inflateRawSync } = await import("node:zlib");
  const es = buildSpanishSchedule(new Uint8Array(readFileSync(join(dir, "gtfs-es.zip"))), [DATE], (b) => inflateRawSync(b));
  assert.deepEqual(es.map((t) => `${t.type} ${t.number}`).sort(), ["AVE 3181", "Alvia 621", "Avant 8058"], "AVE, Alvia i Avant (od 20.12.2026); bez MD, voz 621 samo jednom");
  const e1 = es.find((t) => t.number === "3181");
  assert.equal(e1.country, "es"); assert.ok(e1.id.endsWith(`_es_031811${DATE}`));
  assert.equal(e1.origin, "Madrid-Puerta de Atocha"); assert.equal(e1.dep, "08:30"); assert.equal(e1.stops[0].arr, "08:30:00");
  assert.equal(e1.stops[1].lon, 2.141);
  const e2 = es.find((t) => t.number === "621");
  assert.equal(e2.origin, "Vigo Urzaiz", "cela vožnja, ne deo od Leóna"); assert.equal(e2.stops.length, 3);
  assert.equal(esTrainKey(`006212${DATE}`), "621");
  assert.equal(esStopName("Córdoba-Julio Anguita"), "Córdoba");
  assert.equal(esStopName("Bilbao-Intermod. Abando Indalecio Prieto"), "Bilbao-Abando");
  // 30.12.2026: GTFS-RT without delays -> the trains of Renfe's live map
  const { feedHasDelays, applyFleet } = await import("../lib/spain.mjs");
  const { gtfsToEpoch } = await import("../lib/util.mjs");
  assert.equal(feedHasDelays([]), null);
  assert.equal(feedHasDelays([{ tripUpdate: { trip: {}, stopTimeUpdates: [{ stopId: "1", arrival: { time: 5 } }] } }]), false);
  assert.equal(feedHasDelays([{ tripUpdate: { trip: {}, stopTimeUpdates: [{ stopId: "1", arrival: { delay: 300 } }] } }]), true);
  const day = "2027-01-01", now = gtfsToEpoch(day, "10:16:00");
  const row = { id: "x", service_date: day, stops: [{ id: "71801", dep: "08:50:00", delay: 2 }, { id: "78400", arr: "09:59:00", dep: "10:01:00", delay: 2 }, { id: "04104", arr: "11:00:00", delay: 2 }] };
  const tr = { codComercial: "00438", codEstSig: "78400", horaLlegadaSigEst: "2027-01-01T10:22:00", ultRetraso: "15", time: now - 30 };
  assert.deepEqual(applyFleet(row, tr, now).stops.map((s) => s.delay), [2, 23, 23], "očekivani dolazak na sledeću stanicu");
  assert.equal(applyFleet(row, { ...tr, ultRetraso: "-4", horaLlegadaSigEst: "2027-01-01T09:55:00" }, now).delay_min, 0);
  assert.equal(applyFleet(row, { ...tr, horaLlegadaSigEst: "2027-01-01T08:40:00" }, now).delay_min, 15, "besmislen dolazak: poslednje kašnjenje");
  assert.equal(applyFleet(row, { ...tr, time: now - 3000 }, now), null, "stara pozicija");
}
// Nemačka: voz koji staje još samo na jednoj stanici je otkazan (30.10.2026: ICE 1674 Frankfurt–Bremen, 8 od 9 otkazano),
// a voz koji vozi bar deo puta (IC 2162 samo Vaihingen–Karlsruhe) nije
{
  const { germanUpdates, deNorm, fastEpoch } = await import("../lib/germany.mjs");
  const day = "2026-10-30", iso = (hms) => new Date(fastEpoch(day, hms) * 1000).toISOString();
  const mk = (id, names, times) => ({ id, service_date: day, type: "ICE", number: "", stops: names.map((name, i) => ({ name, arr: i ? times[i] : null, dep: i < names.length - 1 ? times[i] : null })) });
  const plan = (num, names, times, cancelledUpTo) => names.map((n, i) => ({ cat: "ICE", num, hub: deNorm(n), eva: i,
    ar_pt: i ? iso(times[i]) : null, dp_pt: i < names.length - 1 ? iso(times[i]) : null, cs: i < cancelledUpTo ? "c" : null }));
  const names = ["Frankfurt(Main)Hbf", "Gießen", "Kassel-Wilhelmshöhe", "Hannover Hbf", "Bremen Hbf"];
  const times = ["06:26:00", "07:08:00", "08:29:00", "09:45:00", "10:45:00"];
  const [one] = germanUpdates([mk("a", names, times)], plan("1674", names, times, 4), 0);
  assert.equal(one.cancelled, true, "ICE samo sa jednom stanicom = otkazan");
  const [part] = germanUpdates([mk("b", names, times)], plan("1676", names, times, 3), 0);
  assert.equal(part.cancelled, false, "deo puta vozi = nije otkazan");
  const [full] = germanUpdates([mk("c", names, times)], plan("1678", names, times, 0), 0);
  assert.equal(full.cancelled, false);
}
// ---- Švajcarska: OJP za vozove kojih nema u GTFS-RT feedu (IR 75 Konstanz–Luzern)
{
  const { parseOjp, ojpUpdate, pickStation, stationKey, guessJourneyRef } = await import("../lib/swiss-ojp.mjs");
  assert.equal(stationKey("ch:1:sloid:6131:2:2"), "ch:1:sloid:6131");
  assert.equal(stationKey("8014586_gen:missingSLOID_pf:2"), "8014586");
  assert.equal(stationKey("8506131"), "ch:1:sloid:6131", "švajcarski UIC = ista stanica kao SLOID");
  assert.equal(guessJourneyRef("2118"), "ch:1:sjyid:100001:2118-001");
  const [ev] = parseOjp(readFileSync(join(here, "ojp-tripinfo-ir2118.xml"), "utf8"));
  assert.equal(ev.number, "2118"); assert.equal(ev.day, "2026-12-20"); assert.equal(ev.ref, "ch:1:sjyid:100001:2118-001");
  assert.equal(ev.calls.length, 12); assert.equal(ev.calls[0].key, "8014586"); assert.equal(ev.calls[11].key, "ch:1:sloid:5000");
  // naš red vožnje (lokalno vreme, UTC+1) napravljen iz planiranih vremena OJP-a, sa drugim peronima nego OJP
  const loc = (t) => (t == null ? null : new Date((t + 3600) * 1000).toISOString().slice(11, 19));
  const stops = ev.calls.map((c, i) => ({ seq: i + 1, id: c.key + (c.key.startsWith("ch:") ? ":9:9" : ""), arr: loc(c.arrPlan), dep: loc(c.depPlan) }));
  const row = { id: "2026-12-20_ch_x", number: "2118", service_date: "2026-12-20", stops };
  const u = ojpUpdate(row, ev, Date.parse("2026-12-20T10:20:00Z") / 1000);
  assert.equal(u.d.length, 12); assert.equal(u.d[0][0], 1, "Konstanz: polazak 54 s kasnije = 1 min");
  assert.equal(u.cancelled, false);
  assert.ok(u.d.every(([m, sk]) => m >= 0 && sk === false));
  assert.equal(pickStation(row, Date.parse("2026-12-20T10:20:00Z") / 1000).key, "ch:1:sloid:6131", "Kreuzlingen: prošao pre manje od 5 min");
  assert.equal(pickStation(row, Date.parse("2026-12-20T10:25:00Z") / 1000).key, "ch:1:sloid:6105", "sledeća švajcarska stanica: Weinfelden");
  assert.equal(ojpUpdate(row, { ...ev, calls: ev.calls.map((c) => ({ ...c, arrEst: null, depEst: null })) }, 0), null, "bez procene = bez podataka uživo");
  const off = ojpUpdate(row, { ...ev, cancelled: true }, 0);
  assert.equal(off.cancelled, true); assert.equal(off.delay_min, 0);
}
// ---- GoVolta: 0 minuta van Holandije znači "nema podatka", ne "na vreme"
{
  const src = readFileSync(join(here, "../../lib/format.js"), "utf8");
  const grab = src.slice(src.indexOf("const inNL"), src.indexOf("// Is the train's delay unknown")).replace("export ", "");
  const noLiveStop = new Function(grab + "return noLiveStop;")();
  const gv = { type: "GoVolta" }, stop = (lat, lon, delay = 0, skipped = false) => ({ lat, lon, delay, skipped });
  assert.equal(noLiveStop(gv, stop(48.8817, 2.3559)), true, "Paris-Nord bez podatka");
  assert.equal(noLiveStop(gv, stop(52.3099, 7.1579)), true, "Bad Bentheim bez podatka");
  assert.equal(noLiveStop(gv, stop(51.216, 4.4211, 14)), false, "Antwerpen sa kašnjenjem");
  assert.equal(noLiveStop(gv, stop(51.5408, 4.4592)), false, "Roosendaal je u Holandiji");
  assert.equal(noLiveStop(gv, stop(52.2617, 6.7945)), false, "Hengelo je u Holandiji");
  assert.equal(noLiveStop({ type: "Eurostar" }, stop(48.8817, 2.3559)), false, "važi samo za GoVoltu");
}
// ---- Danska: kašnjenja, preskočene stanice i peroni iz SIRI-ET
{
  const { dkUpdate } = await import("../../supabase/functions/sync-dk/live.mjs");
  const S = (id, arr, dep, pf = null) => [0, id, arr, dep, 0, false, pf, null];
  const row = { id: "x", service_date: "2026-12-22", stops: [S("000008600858", null, "16:26:00"), S("000008600626", "16:40:00", "16:45:00", "5"), S("000008600053", "19:30:00", "19:35:00"), S("000008600020", "20:53:00", null)],
    live: { 8600858: [null, 0, false, "2"], 8600626: [3, 4, false, "7"], 8600053: [12, 14, false, "4"], 8600020: [11, null, true, "3"] } };
  const u = dkUpdate(row, "2026-12-22", 17 * 60);
  assert.deepEqual(u.d, [[0, false, null, "2"], [4, false, "7", null], [14, false, null, "4"], [11, true, null, "3"]], "prvi peron = pf, promena = apf, otkazana stanica = skipped");
  assert.equal(u.delay_min, 14); assert.equal(u.cancelled, false);
  assert.equal(dkUpdate(row, "2026-12-22", 23 * 60).delay_min, 14, "skraćen voz: kašnjenje poslednje stanice na kojoj staje");
  assert.equal(dkUpdate({ ...row, stops: row.stops.map((s) => { const c = [...s]; c[6] = { 8600858: "2", 8600626: "7", 8600053: "4", 8600020: "3" }[s[1].slice(5)]; return c; }) }, "2026-12-22", 1000).d.every((x) => x[2] === null && x[3] === null), true, "isti peron = bez promene");
  assert.equal(dkUpdate({ ...row, live: {} }, "2026-12-22", 1000), null, "bez podataka uživo");
  const all = Object.fromEntries(Object.entries(row.live).map(([k, v]) => [k, [v[0], v[1], true, v[3]]]));
  assert.equal(dkUpdate({ ...row, live: all }, "2026-12-22", 1000).cancelled, true);
  // Hamburg nema u danskim podacima: nosi kašnjenje iz Padborga; posle ponoći (24:11) i dan posle
  const ec = { id: "y", service_date: "2026-12-22", stops: [S("000008600100", "22:53:00", "23:02:00"), S("000008020400", "24:56:00", null)], live: { 8600100: [20, 25, false, null] } };
  const e = dkUpdate(ec, "2026-12-23", 30);
  assert.deepEqual(e.d[1], [25, false, null, null]); assert.equal(e.delay_min, 25);
  // iz Nemačke: kašnjenje iz nemačkih podataka važi do granice i dalje, dok danski podaci ne jave svoje
  const nb = { id: "z", service_date: "2026-12-22", names: ["Berlin Hbf", "Padborg", "Odense"], stops: [S("000008031922", null, "14:52:00"), S("000008600100", "16:53:00", "17:00:00"), S("000008600512", "18:25:00", null)], de: { "Berlin Hbf": [61, false], Padborg: [61, false] } };
  assert.deepEqual(dkUpdate(nb, "2026-12-22", 900).d.map((x) => x[0]), [61, 61, 61]);
  assert.deepEqual(dkUpdate({ ...nb, live: { 8600512: [43, null, false, "4"] } }, "2026-12-22", 1000).d.map((x) => x[0]), [61, 61, 43]);
  assert.deepEqual(dkUpdate({ ...ec, names: ["Padborg", "Hamburg Hbf"], de: { "Hamburg Hbf": [0, false] } }, "2026-12-23", 30).d[1][0], 25, "nemačka 0 pre dolaska = još nepoznato");
}
console.log("✔ Svi testovi su prošli");
