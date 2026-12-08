import FaqPage, { faqMetadata } from "@/components/FaqPage";

// Questions and answers about train punctuality in Europe (fr); content in lib/faq.js
export const dynamic = "force-static";
export const metadata = faqMetadata("fr");

export default function Page() {
  return <FaqPage lang="fr" />;
}
