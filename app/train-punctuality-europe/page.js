import FaqPage, { faqMetadata } from "@/components/FaqPage";

// Questions and answers about train punctuality in Europe (en); content in lib/faq.js
export const dynamic = "force-static";
export const metadata = faqMetadata("en");

export default function Page() {
  return <FaqPage lang="en" />;
}
