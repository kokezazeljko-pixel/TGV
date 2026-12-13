// Emails for "My trains": a saved train is late or cancelled, and after a long delay a refund reminder.
// Run by pg_cron every 5 minutes (x-cron-token). Which emails are due comes from the SQL function notify_due();
// each one is sent once (notify_log). Sent with Brevo (BREVO_API_KEY in Edge Function secrets).
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, BREVO = Deno.env.get("BREVO_API_KEY") || "";
const SITE = "https://www.trainpunctuality.com";

async function rest(method: string, path: string, body?: unknown) {
  const res = await fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "return=minimal,resolution=ignore-duplicates" }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} -> ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const t = await res.text(); return t ? JSON.parse(t) : null;
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const typeSlug = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const short = (s: string) => String(s || "").replace(/\s*\(.*?\)\s*/g, " ").trim();

// where to claim, per country (operator pages checked 11.12.2026)
const CLAIM: Record<string, string> = {
  de: "https://www.bahn.de/faq/pk/service/buchung/fahrgastrechte",
  at: "https://www.oebb.at/de/reiseplanung-services/nach-ihrer-reise/fahrgastrechte/zugverspaetungen",
  ch: "https://www.sbb.ch/fr/aide-et-contact/remboursement-indemnisation/remboursements-indemnisations/indemnisation-cas-retard/formulaire-retard.html",
  fr: "https://www.sncf-voyageurs.com/fr/contactez-nous/en-cas-de-retard/tgv-inoui-intercites/",
  es: "https://www.renfe.com/es/es/ayuda/compromiso-puntualidad.html",
  nl: "https://gtbv-formulier.ns.nl/ns/klantenservice-geld-terug-bij-vertraging",
  be: "https://www.belgiantrain.be/fr/support/customer-service/compensation",
  lu: "https://guichet.public.lu/en/citoyens/transport/droits-voyageurs/annulation-dommages-retard/droit-passagers-ferroviaires.html",
};
const EU = "https://europa.eu/youreurope/citizens/travel/passenger-rights/rail/index_en.htm";

type Row = { user_id: string; email: string; lang: string; train_id: string; kind: string; country: string; type: string; number: string; origin: string; destination: string; dep: string; arr: string; service_date: string; delay: number; threshold: number };
type Txt = { subj: (n: string, d: number) => string; head: (n: string, d: number) => string; body: (r: Row) => string; btn: string };

const T: Record<string, { delay: Txt; cancel: Txt; refund: Txt; foot: string; manage: string; cert: string }> = {
  en: {
    delay: { subj: (n, d) => `${n} is running ${d} min late`, head: (n, d) => `${n} is running ${d} minutes late`, body: (r) => `Your saved train ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (departure ${r.dep}) is currently ${r.delay} minutes late.`, btn: "Follow the train live" },
    cancel: { subj: (n) => `${n} is cancelled today`, head: (n) => `${n} is cancelled today`, body: (r) => `Your saved train ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (departure ${r.dep}) does not run today, according to the operator's live data.`, btn: "See the train page" },
    refund: { subj: (n, d) => `${n} arrived ${d} min late – you may get money back`, head: (n, d) => `${d} minutes late: you may get money back`, body: (r) => `${r.type} ${r.number} reached ${short(r.destination)} ${r.delay} minutes late. If you travelled on it, the operator usually owes you part of the fare from ${r.threshold} minutes of delay at your destination. Check the conditions and claim here:`, btn: "Claim compensation" },
    foot: "Live train delays and punctuality across Europe", manage: "Manage your trains and alerts", cert: "Delay confirmation with the times at every stop (PDF, to attach to your claim)",
  },
  de: {
    delay: { subj: (n, d) => `${n} hat ${d} Min. Verspätung`, head: (n, d) => `${n} hat ${d} Minuten Verspätung`, body: (r) => `Ihr gespeicherter Zug ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (Abfahrt ${r.dep}) ist zurzeit ${r.delay} Minuten verspätet.`, btn: "Zug live verfolgen" },
    cancel: { subj: (n) => `${n} fällt heute aus`, head: (n) => `${n} fällt heute aus`, body: (r) => `Ihr gespeicherter Zug ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (Abfahrt ${r.dep}) fährt heute laut Echtzeitdaten des Betreibers nicht.`, btn: "Zur Zugseite" },
    refund: { subj: (n, d) => `${n} kam ${d} Min. zu spät – Geld zurück möglich`, head: (n, d) => `${d} Minuten Verspätung: Geld zurück möglich`, body: (r) => `${r.type} ${r.number} kam ${r.delay} Minuten verspätet in ${short(r.destination)} an. Wenn Sie mitgefahren sind, steht Ihnen meist ab ${r.threshold} Minuten Verspätung am Ziel ein Teil des Fahrpreises zu. Bedingungen prüfen und hier beantragen:`, btn: "Entschädigung beantragen" },
    foot: "Zugverspätungen live und Pünktlichkeit in Europa", manage: "Ihre Züge und Benachrichtigungen verwalten", cert: "Verspätungsbestätigung mit den Zeiten an jedem Halt (PDF, für Ihren Antrag)",
  },
  fr: {
    delay: { subj: (n, d) => `${n} a ${d} min de retard`, head: (n, d) => `${n} a ${d} minutes de retard`, body: (r) => `Votre train enregistré ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (départ ${r.dep}) a actuellement ${r.delay} minutes de retard.`, btn: "Suivre le train en direct" },
    cancel: { subj: (n) => `${n} est supprimé aujourd’hui`, head: (n) => `${n} est supprimé aujourd’hui`, body: (r) => `Votre train enregistré ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (départ ${r.dep}) ne circule pas aujourd’hui, selon les données en direct de l’opérateur.`, btn: "Voir la page du train" },
    refund: { subj: (n, d) => `${n} est arrivé avec ${d} min de retard – remboursement possible`, head: (n, d) => `${d} minutes de retard : remboursement possible`, body: (r) => `${r.type} ${r.number} est arrivé à ${short(r.destination)} avec ${r.delay} minutes de retard. Si vous étiez à bord, l’opérateur vous doit en général une partie du billet à partir de ${r.threshold} minutes de retard à destination. Conditions et demande ici :`, btn: "Demander une compensation" },
    foot: "Retards de trains en direct et ponctualité en Europe", manage: "Gérer vos trains et alertes", cert: "Attestation de retard avec les horaires à chaque arrêt (PDF, à joindre à votre demande)",
  },
  nl: {
    delay: { subj: (n, d) => `${n} heeft ${d} min vertraging`, head: (n, d) => `${n} heeft ${d} minuten vertraging`, body: (r) => `Je opgeslagen trein ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (vertrek ${r.dep}) heeft nu ${r.delay} minuten vertraging.`, btn: "Volg de trein live" },
    cancel: { subj: (n) => `${n} rijdt vandaag niet`, head: (n) => `${n} rijdt vandaag niet`, body: (r) => `Je opgeslagen trein ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (vertrek ${r.dep}) rijdt vandaag niet, volgens de live gegevens van de vervoerder.`, btn: "Bekijk de treinpagina" },
    refund: { subj: (n, d) => `${n} kwam ${d} min te laat – mogelijk geld terug`, head: (n, d) => `${d} minuten vertraging: mogelijk geld terug`, body: (r) => `${r.type} ${r.number} kwam ${r.delay} minuten te laat aan in ${short(r.destination)}. Reisde je mee, dan heb je meestal vanaf ${r.threshold} minuten vertraging op je bestemming recht op een deel van je ticketprijs. Voorwaarden en aanvraag:`, btn: "Compensatie aanvragen" },
    foot: "Live treinvertragingen en stiptheid in Europa", manage: "Beheer je treinen en meldingen", cert: "Vertragingsbewijs met de tijden op elke halte (PDF, voor je aanvraag)",
  },
  es: {
    delay: { subj: (n, d) => `${n} lleva ${d} min de retraso`, head: (n, d) => `${n} lleva ${d} minutos de retraso`, body: (r) => `Tu tren guardado ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (salida ${r.dep}) lleva ahora ${r.delay} minutos de retraso.`, btn: "Seguir el tren en directo" },
    cancel: { subj: (n) => `${n} está cancelado hoy`, head: (n) => `${n} está cancelado hoy`, body: (r) => `Tu tren guardado ${r.type} ${r.number} ${short(r.origin)} → ${short(r.destination)} (salida ${r.dep}) no circula hoy, según los datos en directo del operador.`, btn: "Ver la página del tren" },
    refund: { subj: (n, d) => `${n} llegó con ${d} min de retraso – puedes recuperar dinero`, head: (n, d) => `${d} minutos de retraso: puedes recuperar dinero`, body: (r) => `${r.type} ${r.number} llegó a ${short(r.destination)} con ${r.delay} minutos de retraso. Si viajabas en él, el operador suele devolverte parte del billete a partir de ${r.threshold} minutos de retraso en tu destino. Condiciones y solicitud:`, btn: "Pedir la compensación" },
    foot: "Retrasos de trenes en directo y puntualidad en Europa", manage: "Gestionar tus trenes y avisos", cert: "Justificante de retraso con las horas en cada parada (PDF, para tu reclamación)",
  },
};

function mail(r: Row) {
  const L = T[r.lang] || T.en, X = (L as any)[r.kind] as Txt, n = `${r.type} ${r.number}`;
  // utm_*: Vercel Analytics shows visits from these emails under "UTM Parameters"
  const utm = `utm_source=alert&utm_medium=email&utm_campaign=${r.kind}`;
  const page = `${SITE}/train/${r.country}/${typeSlug(r.type)}-${r.number}?${utm}`;
  const href = r.kind === "refund" ? (CLAIM[r.country] || EU) : page;
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#eef2f7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f7;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;overflow:hidden;font-family:Arial,Helvetica,sans-serif">
<tr><td style="background:#0c1730;padding:18px 28px"><a href="${SITE}/?${utm}" style="font-size:18px;font-weight:bold;color:#ffffff;text-decoration:none"><img src="${SITE}/icon-192.png" width="32" height="32" alt="" style="vertical-align:middle;border:0;border-radius:7px">&nbsp; <span style="vertical-align:middle">Train <span style="color:#35d6ff">Punctuality</span></span></a></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#0c1730">${esc(X.head(n, r.delay))}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5;color:#33415c">${esc(X.body(r))}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:8px;background:${r.kind === "delay" ? "#1d4ed8" : r.kind === "cancel" ? "#c2410c" : "#15803d"}"><a href="${href}" style="display:inline-block;padding:13px 26px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:8px">${esc(X.btn)}</a></td></tr></table>
${r.kind === "refund" ? `<p style="margin:20px 0 0;font-size:15px;line-height:1.5"><a href="${SITE}/certificate/${encodeURIComponent(r.train_id)}?${utm}" style="color:#1d4ed8;font-weight:bold">📄 ${esc(L.cert)}</a></p><p style="margin:12px 0 0;font-size:13px;color:#6b7a90"><a href="${page}" style="color:#6b7a90">${esc(n)} – trainpunctuality.com</a></p>` : ""}
</td></tr>
<tr><td style="padding:16px 28px;background:#f5f7fa;font-size:12px;line-height:1.6;color:#8a97ab">${esc(L.foot)} · <a href="${SITE}/prijava?${utm}" style="color:#8a97ab">${esc(L.manage)}</a></td></tr>
</table></td></tr></table></body></html>`;
  return { subject: X.subj(n, r.delay), html };
}

async function send(r: Row) {
  const { subject, html } = mail(r);
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": BREVO, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: { name: "Train Punctuality", email: "noreply@trainpunctuality.com" }, to: [{ email: r.email }], subject, htmlContent: html, tags: [`notify-${r.kind}`] }),
  });
  if (!res.ok) throw new Error(`brevo ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

Deno.serve(async (req) => {
  const token = req.headers.get("x-cron-token") || "";
  if (!(token && await rest("POST", "rpc/cron_token_ok", { t: token }))) return json({ error: "forbidden" }, 403);
  if (!BREVO) return json({ error: "BREVO_API_KEY not set" }, 500);
  const url = new URL(req.url);
  // ?preview=<kind>&lang=<xx>: returns a sample email (no sending), to check the look
  if (url.searchParams.get("preview")) {
    const r = { kind: url.searchParams.get("preview"), lang: url.searchParams.get("lang") || "en", type: "ICE", number: "597", country: "de", origin: "Berlin Hbf", destination: "München Hbf", dep: "08:34", delay: 72, threshold: 60 } as Row;
    return new Response(mail(r).html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  const due: Row[] = (await rest("POST", "rpc/notify_due", {})) || [];
  let sent = 0; const errors: string[] = [];
  for (const r of due.slice(0, 50)) {
    try { await send(r); await rest("POST", "notify_log", [{ user_id: r.user_id, train_id: r.train_id, kind: r.kind, delay: r.delay }]); sent++; }
    catch (e) { errors.push(`${r.train_id}/${r.kind}: ${String(e).slice(0, 150)}`); }
  }
  const out = { due: due.length, sent, errors };
  if (due.length) console.log(JSON.stringify(out));
  return json(out);
});
