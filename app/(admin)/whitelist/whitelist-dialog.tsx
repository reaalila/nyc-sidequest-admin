"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { managementButton, secondaryButton } from "../(llm)/llm-ui";

import { whitelistInput } from "./whitelist-style";

function SaveButton({ deleting }: { deleting: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}
    className={`${deleting ? "inline-flex h-10 items-center rounded-xl bg-[#853F32] px-4 text-xs font-semibold text-white hover:bg-[#733F31] focus-visible:outline-2 focus-visible:outline-[#93533E]" : managementButton} disabled:opacity-50`}>
    {pending ? (deleting ? "Deleting…" : "Saving…") : deleting ? "Confirm delete" : "Save Changes"}
  </button>;
}

export function WhitelistDialog({ entry, deleting, isDomain, closeHref, action }: {
  entry: { id: string; value: string };
  deleting: boolean;
  isDomain: boolean;
  closeHref: string;
  action: (form: FormData) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const close = () => router.replace(closeHref, { scroll: false });
  const triggerId = `whitelist-${deleting ? "delete" : "edit"}-${entry.id}`;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      document.getElementById(triggerId)?.focus({ preventScroll: true });
    };
  }, [triggerId]);

  const label = isDomain ? "domain" : "e-mail address";
  return <dialog ref={dialog} data-whitelist-dialog aria-labelledby="whitelist-dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto overscroll-contain rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-0 text-[#26211E] backdrop:bg-black/55">
    <header className="sticky top-0 flex items-center justify-between gap-4 border-b border-[#E6D9C9] bg-[#F3E7D7] px-5 py-3">
      <h2 id="whitelist-dialog-title" className="text-[17px] font-bold">{deleting ? "Delete" : "Edit"} {label}</h2>
      <button type="button" aria-label="Close dialog" onClick={close}
        className="flex size-8 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]">
        <X size={16} aria-hidden />
      </button>
    </header>
    <form action={action} className="p-5 text-[13px]">
      <input type="hidden" name="id" value={entry.id} />
      <input type="hidden" name="operation" value={deleting ? "delete" : "update"} />
      {deleting ? <>
        <p className="[overflow-wrap:anywhere]">Remove <strong>{entry.value}</strong> from the list?</p>
        <input type="hidden" name="confirm" value="yes" />
      </> : <label className="block font-semibold">
        {isDomain ? "Domain" : "E-mail address"}
        <input name="value" type={isDomain ? "text" : "email"} defaultValue={entry.value} autoFocus autoCapitalize="none"
          maxLength={isDomain ? 253 : 254} required className={`mt-1.5 font-normal ${whitelistInput}`} />
      </label>}
      <div className="mt-5 flex justify-end gap-2 border-t border-[#E6D9C9] pt-4">
        <button type="button" className={secondaryButton} onClick={close} autoFocus={deleting}>Cancel</button>
        <SaveButton deleting={deleting} />
      </div>
    </form>
  </dialog>;
}
