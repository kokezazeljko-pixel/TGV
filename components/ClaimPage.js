import Link from "next/link";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { CLAIM_PAGES, CLAIM_LANGS, CLAIM_LABEL } from "@/lib/claim";
import { CLAIM, CLAIM_EU } from "@/lib/certificate";

// "How to claim money back after a late train" page in one language (content in lib/claim.js). Static: no
// database call per visit. Carries schema.org FAQPage and HowTo data for Google and AI answers.
export function claimMetadata(lang) {
  const c = CLAIM_PAGES[lang];
  return {
    title: c.title,
    description: c.desc,
    alternates: { canonical: c.path, languages: Object.fromEntries(CLAIM_LANGS.map((l) => [l, CLAIM_PAGES[l].path])) },
    openGraph: { title: c.title, description: c.desc, url: c.path, type: "article" },
  };
}

export default function ClaimPage({ lang }) {
  const c = CLAIM_PAGES[lang];
  const ld = [
    {
      "@context": "https://schema.org", "@type": "FAQPage", inLanguage: lang,
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
      mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
    {
      "@context": "https://schema.org", "@type": "HowTo", inLanguage: lang, name: c.stepsTitle,
      step: c.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s })),
    },
  ];
  return (
    <article lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <Link href="/" className="back">← {SITE_NAME}</Link>
      <div className="thead">
        <h1>{c.h1}</h1>
        <p>{c.intro}</p>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>{c.stepsTitle}</h2>
        <ol className="claim-steps">{c.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <Link className="primary" href="/">{c.cta} →</Link>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>{c.rulesTitle}</h2>
        <table className="cert-table">
          <tbody>
            {c.rules.map(([who, from, cc]) => (
              <tr key={cc}><td>{who}</td><td>{from}</td><td><a href={CLAIM[cc] || CLAIM_EU} target="_blank" rel="noopener noreferrer">{c.claimLink} ↗</a></td></tr>
            ))}
          </tbody>
        </table>
        <p className="muted small" style={{ marginBottom: 0 }}>{c.rulesNote}</p>
      </section>

      <h2 style={{ fontSize: "1.25em", margin: "24px 0 0" }}>{c.faqTitle}</h2>
      {c.faq.map(([q, a]) => (
        <section className="card" key={q} style={{ marginTop: 12 }}>
          <h3 style={{ fontSize: "1.05em", marginTop: 0 }}>{q}</h3>
          <p style={{ marginBottom: 0 }}>{a}</p>
        </section>
      ))}

      <p className="muted small" style={{ marginTop: 16 }}>
        {c.other}: {CLAIM_LANGS.filter((l) => l !== lang).map((l, i) => <span key={l}>{i ? " · " : ""}<Link href={CLAIM_PAGES[l].path} hrefLang={l}>{CLAIM_LABEL[l]}</Link></span>)}
      </p>
    </article>
  );
}
