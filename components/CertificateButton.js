"use client";

import Link from "next/link";
import { useLang } from "@/components/LangProvider";
import { ct } from "@/lib/certificate";
import { track } from "@/lib/track";

// Button on a train's page, shown once the train has arrived late enough for a refund (or was cancelled)
export default function CertificateButton({ train }) {
  const { lang } = useLang();
  const C = ct(lang);
  return (
    <p className="certbtn">
      <Link className="primary" href={`/certificate/${encodeURIComponent(train.id)}`} prefetch={false} onClick={() => track("Certificate button", { country: train.country })}>{C.btn}</Link>
      <span className="muted small">{C.btnHint}</span>
    </p>
  );
}
