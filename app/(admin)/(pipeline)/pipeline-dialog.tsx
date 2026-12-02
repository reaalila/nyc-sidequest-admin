"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

export function PipelineDialog({ title, closeHref, triggerId, children }: {
  title: string; closeHref: string; triggerId: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const close = () => router.replace(closeHref, { scroll: false });
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.getElementById(triggerId)?.focus({ preventScroll: true });
    };
  }, [triggerId]);
  return <dialog ref={ref} data-pipeline-dialog aria-labelledby="pipeline-dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-[38rem] overflow-y-auto overscroll-contain rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-0 text-[#26211E] backdrop:bg-black/55">
    <header className="sticky top-0 flex items-center justify-between gap-4 border-b border-[#E6D9C9] bg-[#F3E7D7] px-5 py-3">
      <h2 id="pipeline-dialog-title" className="text-[17px] font-bold">{title}</h2>
      <button type="button" onClick={close} aria-label="Close dialog"
        className="flex size-8 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]">
        <X size={16} aria-hidden />
      </button>
    </header>
    <div className="p-5">{children}</div>
  </dialog>;
}
