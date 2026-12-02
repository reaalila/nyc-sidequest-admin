"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

export function RegistrySuccessNotice({ result, message, notice, durationMs = 4000 }: {
  result: "saved" | "deleted"; message: string; notice?: string; durationMs?: number;
}) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("result") === result && (!notice || url.searchParams.get("notice") === notice)) {
      url.searchParams.delete("result");
      if (notice) url.searchParams.delete("notice");
      window.history.replaceState(null, "", url);
    }
    const timeout = window.setTimeout(() => setVisible(false), durationMs);
    return () => window.clearTimeout(timeout);
  }, [durationMs, notice, result]);

  if (!visible) return null;
  return <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] px-3 py-2 text-sm">
    <p role="status">{message}</p>
    <button type="button" aria-label="Dismiss success message" onClick={() => setVisible(false)}
      className="inline-flex size-6 shrink-0 items-center justify-center rounded hover:bg-[#F3E7D7] focus-visible:outline-2 focus-visible:outline-[#93533E]">
      <X size={14} aria-hidden />
    </button>
  </div>;
}
