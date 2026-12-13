import ClaimPage, { claimMetadata } from "@/components/ClaimPage";

// How to claim money back after a late train, with the delay confirmation (fr); content in lib/claim.js
export const dynamic = "force-static";
export const metadata = claimMetadata("fr");

export default function Page() {
  return <ClaimPage lang="fr" />;
}
