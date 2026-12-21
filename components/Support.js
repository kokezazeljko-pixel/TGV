"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/components/LangProvider";
import { KOFI_URL } from "@/lib/site";
import { track } from "@/lib/track";

// "Support" button and a small window explaining donations (through Ko-fi)
export default function SupportButton({ className = "supportbtn" }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" className={className} onClick={() => { setOpen(true); track("Support open"); }}>♥ {t("support")}</button>
      {open && (
        <div className="modal-back" onClick={() => setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="support-title" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-x" aria-label={t("close")} onClick={() => setOpen(false)}>×</button>
            <div className="modal-heart" aria-hidden="true">♥</div>
            <h3 id="support-title">{t("supportTitle")}</h3>
            <p>{t("supportText")}</p>
            <ul className="modal-list">
              <li>{t("supportUse1")}</li>
              <li>{t("supportUse2")}</li>
              <li>{t("supportUse3")}</li>
            </ul>
            <a className="primary kofi" href={KOFI_URL} target="_blank" rel="noopener noreferrer" onClick={() => track("Ko-fi click", { from: "support" })}>☕ {t("supportBtn")}</a>
            <p className="muted small">{t("supportNote")}</p>
          </div>
        </div>
      )}
    </>
  );
}

// Small "support" card shown where a visitor has just got what they came for: on a train's page
// (where most visitors land from a search) and under the delay confirmation. Goes straight to Ko-fi.
const CARD = {
  en: {
    train: ["Free, no ads, made by one person", "Train Punctuality follows thousands of trains across Europe every day. If this page helped you, a coffee keeps it running."],
    certificate: ["Getting your money back?", "This confirmation is free and the site is made by one person. A €3 coffee helps keep it that way."],
    btn: "☕ Buy a coffee on Ko-fi",
  },
  de: {
    train: ["Kostenlos, werbefrei, von einer Person gemacht", "Train Punctuality verfolgt jeden Tag Tausende Züge in ganz Europa. Wenn Ihnen diese Seite geholfen hat, hält ein Kaffee sie am Laufen."],
    certificate: ["Bekommen Sie Ihr Geld zurück?", "Diese Bestätigung ist kostenlos und die Website wird von einer Person gemacht. Ein Kaffee für 3 € hilft, dass es so bleibt."],
    btn: "☕ Einen Kaffee auf Ko-fi spendieren",
  },
  fr: {
    train: ["Gratuit, sans pub, fait par une seule personne", "Train Punctuality suit chaque jour des milliers de trains en Europe. Si cette page vous a aidé, un café le fait vivre."],
    certificate: ["Vous allez être remboursé ?", "Cette attestation est gratuite et le site est fait par une seule personne. Un café à 3 € l’aide à le rester."],
    btn: "☕ Offrir un café sur Ko-fi",
  },
  nl: {
    train: ["Gratis, zonder advertenties, gemaakt door één persoon", "Train Punctuality volgt elke dag duizenden treinen in heel Europa. Heb je iets aan deze pagina, dan houdt een koffie hem draaiende."],
    certificate: ["Krijg je je geld terug?", "Deze bevestiging is gratis en de site wordt door één persoon gemaakt. Een koffie van €3 helpt om dat zo te houden."],
    btn: "☕ Trakteer op een koffie via Ko-fi",
  },
  es: {
    train: ["Gratis, sin anuncios, hecho por una sola persona", "Train Punctuality sigue cada día miles de trenes en toda Europa. Si esta página te ha ayudado, un café ayuda a mantenerla."],
    certificate: ["¿Vas a recuperar tu dinero?", "Este justificante es gratuito y la web la hace una sola persona. Un café de 3 € ayuda a que siga así."],
    btn: "☕ Invitar a un café en Ko-fi",
  },
  pt: {
    train: ["Grátis, sem anúncios, feito por uma só pessoa", "O Train Punctuality acompanha todos os dias milhares de comboios na Europa. Se esta página o ajudou, um café ajuda a mantê-la."],
    certificate: ["Vai recuperar o seu dinheiro?", "Esta declaração é gratuita e o site é feito por uma só pessoa. Um café de 3 € ajuda a que continue assim."],
    btn: "☕ Oferecer um café no Ko-fi",
  },
  pl: {
    train: ["Za darmo, bez reklam, robione przez jedną osobę", "Train Punctuality codziennie śledzi tysiące pociągów w całej Europie. Jeśli ta strona Ci pomogła, kawa pomaga ją utrzymać."],
    certificate: ["Odzyskujesz pieniądze?", "To potwierdzenie jest darmowe, a stronę robi jedna osoba. Kawa za 3 € pomaga, żeby tak zostało."],
    btn: "☕ Postaw kawę na Ko-fi",
  },
};

export function SupportCard({ from = "train" }) {
  const { lang } = useLang();
  const C = CARD[lang] || CARD.en;
  const [title, text] = C[from] || C.train;
  return (
    <section className="card supcard noprint">
      <div className="supcard-heart" aria-hidden="true">♥</div>
      <div>
        <p className="supcard-title">{title}</p>
        <p className="small">{text}</p>
        <a className="kofi supcard-btn" href={KOFI_URL} target="_blank" rel="noopener noreferrer" onClick={() => track("Ko-fi click", { from })}>{C.btn}</a>
      </div>
    </section>
  );
}
