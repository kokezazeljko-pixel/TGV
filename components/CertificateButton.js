"use client";

import Link from "next/link";
import { useLang } from "@/components/LangProvider";
import { ct } from "@/lib/certificate";

// Button on a train's page, shown once the train has arrived late enough for a refund (or was cancelled)
export default function CertificateButton({ train }) {
  const { lang } = useLang();
  const C = ct(lang);
  return (
    <p className="certbtn">
      <Link className="primary" href={`/certificate/${encodeURIComponent(train.id)}`} prefetch={false}>{C.btn}</Link>
      <span className="muted small">{C.btnHint}</span>
    </p>
  );
}
