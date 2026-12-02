"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

export default function ResponseDialog({ closeHref, triggerId, children }: {
  closeHref: string; triggerId: string; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      document.getElementById(triggerId)?.focus({ preventScroll: true });
    };
  }, [triggerId]);

  const close = () => router.replace(closeHref, { scroll: false });
  return <dialog ref={dialog} data-llm-response-dialog aria-labelledby="llm-response-dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-[52rem] overflow-y-auto overscroll-contain rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-0 text-[#26211E] backdrop:bg-black/60"
  >
    <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#E6D9C9] bg-[#F3E7D7] px-5 py-3">
      <h2 id="llm-response-dialog-title" className="text-[17px] font-bold">LLM Response Details</h2>
      <button type="button" aria-label="Close response details" onClick={close}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]">
        <X aria-hidden size={16} />
      </button>
    </header>
    <div className="p-5">{children}</div>
  </dialog>;
}
