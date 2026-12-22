// Delay confirmation ("Verspätungsbestätigung") for a refund claim: when a train qualifies, the
// links to the railway's claim form, and the texts in en, de, fr, nl, es.
import { stopMins } from "@/lib/format";

// Minutes of delay at the destination from which the railway pays money back (same as refund_threshold() in the database)
export function refundThreshold(country, type) {
  if (country === "fr" && ["TGV INOUI", "Intercités", "IC"].includes(type)) return 30; // SNCF Garantie G30
  if (country === "nl" && ["IC", "ICD", "SPR", "Sprinter"].includes(type)) return 30; // NS Geld terug bij vertraging
  if (country === "dk" && ["IC", "ICL"].includes(type)) return 30; // DSB Rejsetidsgaranti: 50 % from 30 min, 75 % from 60, 100 % from 90
  return 60;
}

// Delay at the last stop the train really served
export function finalDelay(train) {
  const st = (train.stops || []).filter((s) => !s.skipped);
  return st.length ? st[st.length - 1].delay || 0 : train.delay_min || 0;
}

// Cancelled, or at least the refund threshold late at the destination, with live data
export function qualifies(train) {
  if (train.cancelled) return true;
  return !!train.rt_updated_at && finalDelay(train) >= refundThreshold(train.country || "fr", train.type);
}

// Has the train reached its destination (with its delay)? nowMin = serviceMin(train, parisNowMin())
export function hasArrived(train, nowMin) {
  if (train.cancelled) return true;
  const st = train.stops || [];
  if (!st.length) return false;
  const mins = stopMins(st);
  let i = st.length - 1;
  while (i > 0 && st[i].skipped) i--;
  return nowMin >= mins[i] + (st[i].delay || 0);
}

export const CLAIM = {
  de: "https://www.bahn.de/faq/pk/service/buchung/fahrgastrechte",
  at: "https://www.oebb.at/de/reiseplanung-services/nach-ihrer-reise/fahrgastrechte/zugverspaetungen",
  ch: "https://www.sbb.ch/fr/aide-et-contact/remboursement-indemnisation/remboursements-indemnisations/indemnisation-cas-retard/formulaire-retard.html",
  fr: "https://www.sncf-voyageurs.com/fr/contactez-nous/en-cas-de-retard/tgv-inoui-intercites/",
  es: "https://www.renfe.com/es/es/ayuda/compromiso-puntualidad.html",
  nl: "https://gtbv-formulier.ns.nl/ns/klantenservice-geld-terug-bij-vertraging",
  be: "https://www.belgiantrain.be/fr/support/customer-service/compensation",
  lu: "https://guichet.public.lu/en/citoyens/transport/droits-voyageurs/annulation-dommages-retard/droit-passagers-ferroviaires.html",
  dk: "https://www.dsb.dk/alt-om-rejsen/efter-rejsen/rejsetidsgaranti/",
};
export const CLAIM_EU = "https://europa.eu/youreurope/citizens/travel/passenger-rights/rail/index_en.htm";

export const CT = {
  en: {
    btn: "📄 Delay confirmation (PDF)", btnHint: "Times at every stop, for your refund claim.",
    title: "Delay confirmation", date: "Travel date", train: "Train", route: "Route",
    station: "Station", planned: "Planned", actual: "Actual", delay: "Delay",
    arrDelay: "Delay at the destination", cancelled: "This train was cancelled.", skipped: "not served", dep: "dep.", arr: "arr.",
    refundYes: "This is at least {m} minutes, the delay from which the railway pays money back.",
    refundNo: "This is less than {m} minutes, the delay from which the railway usually pays money back.",
    noLive: "There is no live data for this train, so its real times are not known.",
    noLiveEnd: "There is no live data for this train’s arrival at the destination, so its delay there is not known.",
    made: "Made on {d} by trainpunctuality.com · reference {id}",
    note: "Not an official document of the railway. The times come from the railway’s public live data, collected every few minutes; the railway decides on your claim using its own records. Attach this page to your claim together with your ticket.",
    pdf: "Save as PDF / print", claim: "Claim your money back", trainPage: "Train page",
    signIn: "Sign in to get the delay confirmation (free on the day of travel).",
    signInBtn: "Sign in",
    paid: "Delay confirmations for earlier days are part of the paid extra (from €1), together with day-by-day delays.", paidLink: "See the options",
    notFound: "This train is not in our data (we keep about the last 10 days).",
    loading: "Loading…",
  },
  de: {
    btn: "📄 Verspätungsbestätigung (PDF)", btnHint: "Zeiten an jedem Halt, für Ihren Entschädigungsantrag.",
    title: "Verspätungsbestätigung", date: "Reisedatum", train: "Zug", route: "Strecke",
    station: "Bahnhof", planned: "Plan", actual: "Ist", delay: "Verspätung",
    arrDelay: "Verspätung am Ziel", cancelled: "Dieser Zug ist ausgefallen.", skipped: "entfallen", dep: "ab", arr: "an",
    refundYes: "Das sind mindestens {m} Minuten – ab dieser Verspätung gibt es Geld zurück.",
    refundNo: "Das sind weniger als {m} Minuten – erst ab dieser Verspätung gibt es in der Regel Geld zurück.",
    noLive: "Für diesen Zug gibt es keine Live-Daten, seine tatsächlichen Zeiten sind nicht bekannt.",
    noLiveEnd: "Für die Ankunft dieses Zuges am Ziel gibt es keine Live-Daten, seine Verspätung dort ist nicht bekannt.",
    made: "Erstellt am {d} von trainpunctuality.com · Referenz {id}",
    note: "Kein offizielles Dokument des Bahnunternehmens. Die Zeiten stammen aus den öffentlichen Live-Daten der Bahn, alle paar Minuten erfasst; über Ihren Antrag entscheidet die Bahn anhand ihrer eigenen Daten. Legen Sie diese Seite zusammen mit Ihrer Fahrkarte dem Antrag bei.",
    pdf: "Als PDF speichern / drucken", claim: "Geld zurückfordern", trainPage: "Seite des Zuges",
    signIn: "Melden Sie sich an, um die Verspätungsbestätigung zu erhalten (am Reisetag kostenlos).",
    signInBtn: "Anmelden",
    paid: "Bestätigungen für frühere Tage gehören zum kostenpflichtigen Extra (ab 1 €), zusammen mit den Verspätungen Tag für Tag.", paidLink: "Optionen ansehen",
    notFound: "Dieser Zug ist nicht in unseren Daten (wir behalten etwa die letzten 10 Tage).",
    loading: "Wird geladen …",
  },
  fr: {
    btn: "📄 Attestation de retard (PDF)", btnHint: "Les horaires à chaque arrêt, pour votre demande d’indemnisation.",
    title: "Attestation de retard", date: "Date du voyage", train: "Train", route: "Trajet",
    station: "Gare", planned: "Prévu", actual: "Réel", delay: "Retard",
    arrDelay: "Retard à l’arrivée", cancelled: "Ce train a été supprimé.", skipped: "non desservi", dep: "dép.", arr: "arr.",
    refundYes: "C’est au moins {m} minutes, le retard à partir duquel le transporteur rembourse.",
    refundNo: "C’est moins de {m} minutes, le retard à partir duquel le transporteur rembourse en général.",
    noLive: "Il n’y a pas de données en direct pour ce train, ses horaires réels ne sont pas connus.",
    noLiveEnd: "Il n’y a pas de données en direct pour l’arrivée de ce train à destination, son retard n’y est pas connu.",
    made: "Établie le {d} par trainpunctuality.com · référence {id}",
    note: "Ce n’est pas un document officiel du transporteur. Les horaires proviennent de ses données publiques en temps réel, relevées toutes les quelques minutes ; le transporteur décide de votre demande selon ses propres données. Joignez cette page à votre demande avec votre billet.",
    pdf: "Enregistrer en PDF / imprimer", claim: "Demander un remboursement", trainPage: "Page du train",
    signIn: "Connectez-vous pour obtenir l’attestation de retard (gratuite le jour du voyage).",
    signInBtn: "Se connecter",
    paid: "Les attestations des jours précédents font partie de l’option payante (dès 1 €), avec le détail jour par jour.", paidLink: "Voir les options",
    notFound: "Ce train n’est pas dans nos données (nous gardons environ les 10 derniers jours).",
    loading: "Chargement…",
  },
  nl: {
    btn: "📄 Vertragingsbewijs (PDF)", btnHint: "Tijden op elke halte, voor je aanvraag voor geld terug.",
    title: "Vertragingsbewijs", date: "Reisdatum", train: "Trein", route: "Traject",
    station: "Station", planned: "Gepland", actual: "Werkelijk", delay: "Vertraging",
    arrDelay: "Vertraging op de eindbestemming", cancelled: "Deze trein is uitgevallen.", skipped: "niet gestopt", dep: "vertr.", arr: "aank.",
    refundYes: "Dat is minstens {m} minuten, de vertraging vanaf welke je geld terugkrijgt.",
    refundNo: "Dat is minder dan {m} minuten, de vertraging vanaf welke je meestal geld terugkrijgt.",
    noLive: "Voor deze trein zijn er geen live gegevens, de werkelijke tijden zijn niet bekend.",
    noLiveEnd: "Voor de aankomst van deze trein op de eindbestemming zijn er geen live gegevens, de vertraging daar is niet bekend.",
    made: "Gemaakt op {d} door trainpunctuality.com · referentie {id}",
    note: "Geen officieel document van de vervoerder. De tijden komen uit de openbare live gegevens van de vervoerder, om de paar minuten opgehaald; de vervoerder beslist over je aanvraag op basis van eigen gegevens. Voeg deze pagina samen met je kaartje bij je aanvraag.",
    pdf: "Opslaan als PDF / afdrukken", claim: "Geld terug aanvragen", trainPage: "Pagina van de trein",
    signIn: "Log in om het vertragingsbewijs te krijgen (gratis op de reisdag).",
    signInBtn: "Inloggen",
    paid: "Bewijzen voor eerdere dagen horen bij de betaalde extra (vanaf €1), samen met de vertragingen per dag.", paidLink: "Bekijk de opties",
    notFound: "Deze trein staat niet in onze gegevens (we bewaren ongeveer de laatste 10 dagen).",
    loading: "Laden…",
  },
  es: {
    btn: "📄 Justificante de retraso (PDF)", btnHint: "Las horas en cada parada, para tu reclamación.",
    title: "Justificante de retraso", date: "Fecha del viaje", train: "Tren", route: "Recorrido",
    station: "Estación", planned: "Previsto", actual: "Real", delay: "Retraso",
    arrDelay: "Retraso en el destino", cancelled: "Este tren fue cancelado.", skipped: "sin parada", dep: "sal.", arr: "lleg.",
    refundYes: "Son al menos {m} minutos, el retraso a partir del cual el operador devuelve dinero.",
    refundNo: "Son menos de {m} minutos, el retraso a partir del cual el operador suele devolver dinero.",
    noLive: "No hay datos en directo de este tren, así que no se conocen sus horas reales.",
    noLiveEnd: "No hay datos en directo de la llegada de este tren a su destino, así que no se conoce su retraso allí.",
    made: "Creado el {d} por trainpunctuality.com · referencia {id}",
    note: "No es un documento oficial del operador. Las horas proceden de sus datos públicos en directo, recogidos cada pocos minutos; el operador decide sobre tu reclamación con sus propios datos. Adjunta esta página a tu reclamación junto con tu billete.",
    pdf: "Guardar como PDF / imprimir", claim: "Reclamar el dinero", trainPage: "Página del tren",
    signIn: "Inicia sesión para obtener el justificante de retraso (gratis el día del viaje).",
    signInBtn: "Iniciar sesión",
    paid: "Los justificantes de días anteriores forman parte del extra de pago (desde 1 €), junto con el detalle día a día.", paidLink: "Ver las opciones",
    notFound: "Este tren no está en nuestros datos (guardamos unos 10 días).",
    loading: "Cargando…",
  },
};
export const ct = (lang) => CT[lang] || CT.en;
export const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ""));
