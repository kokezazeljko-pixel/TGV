import FaqPage, { faqMetadata } from "@/components/FaqPage";

// Questions and answers about train punctuality in Europe (de); content in lib/faq.js
export const dynamic = "force-static";
export const metadata = faqMetadata("de");

export default function Page() {
  return <FaqPage lang="de" />;
}
