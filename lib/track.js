import { track as vaTrack } from "@vercel/analytics";

// Custom events in Vercel Web Analytics: what visitors do on a page, not only which pages they open
// (certificate, support, Ko-fi, search, country, reports, saved trains). Only short labels such as a country
// code are sent, never free text or anything personal. A failure here must never break the page.
export function track(name, props) {
  try { vaTrack(name, props); } catch {}
}
