import ClaimPage, { claimMetadata } from "@/components/ClaimPage";

// How to claim money back after a late train, with the delay confirmation (nl); content in lib/claim.js
export const dynamic = "force-static";
export const metadata = claimMetadata("nl");

export default function Page() {
  return <ClaimPage lang="nl" />;
}
