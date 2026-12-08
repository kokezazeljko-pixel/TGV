import Link from "next/link";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { FAQ, REPORT, UPDATED } from "@/lib/faq";

// Questions and answers page (EN /train-punctuality-europe, DE /puenktlichkeit-zuege-europa, FR /ponctualite-trains-europe). A static page: no database
// call and no server work per visit. It carries schema.org FAQPage data, so search engines and AI answers can quote it.
export function faqMetadata(lang) {
  const c = FAQ[lang];
  return {
    title: c.title,
    description: c.desc,
    alternates: { canonical: c.path, languages: { en: FAQ.en.path, de: FAQ.de.path, fr: FAQ.fr.path } },
    openGraph: { title: c.title, description: c.desc, url: c.path, type: "article" },
  };
}

export default function FaqPage({ lang }) {
  const c = FAQ[lang];
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    dateModified: UPDATED,
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    mainEntity: c.items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <article lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <Link href="/" className="back">← {SITE_NAME}</Link>
      <div className="thead">
        <h1>{c.title}</h1>
        <p>{c.intro}</p>
      </div>
      {c.items.map(([q, a]) => (
        <section className="card" key={q} style={{ marginTop: 16 }}>
          <h2 style={{ fontSize: "1.1em", marginTop: 0 }}>{q}</h2>
          <p style={{ marginBottom: 0 }}>{a}</p>
        </section>
      ))}
      <section className="card" style={{ marginTop: 16 }}>
        <p style={{ margin: 0 }}>
          <Link href={REPORT}>{c.report} →</Link> · <Link href="/">{c.live} →</Link>{c.other.map(([label, href, hl]) => <span key={href}> · <Link href={href} hrefLang={hl}>{label}</Link></span>)}
        </p>
        <p className="muted small" style={{ marginBottom: 0 }}>{c.updated}: {UPDATED} · {SITE_NAME}</p>
      </section>
    </article>
  );
}
