import Certificate from "@/components/Certificate";

// Delay confirmation for a refund claim; read in the browser with the visitor's sign-in (see components/Certificate.js)
export const metadata = { title: "Delay confirmation", robots: { index: false, follow: false } };

export default async function CertificatePage({ params }) {
  const { id } = await params;
  let tid = id;
  try { tid = decodeURIComponent(id); } catch {}
  return <Certificate id={tid.slice(0, 80)} />;
}
