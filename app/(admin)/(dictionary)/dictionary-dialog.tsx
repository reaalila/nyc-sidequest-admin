"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { ChevronDown, X } from "lucide-react";
import type { DictionaryKind, Term, TermType } from "@/lib/dictionary";
import { managementButton, muted, secondaryButton } from "../(llm)/llm-ui";

const field = "mt-1 block w-full rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3 py-2 text-[13px] font-normal outline-none focus:border-[#C58469]";
const dictionaryDeleteButton = "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#DAB7A5] px-3 text-[12px] font-semibold text-[#853F32] hover:bg-[#F8E8DC] focus-visible:outline-2 focus-visible:outline-[#93533E]";

function Submit({ label, disabled, deleting }: { label: string; disabled: boolean; deleting: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={disabled || pending}
    className={`${deleting ? dictionaryDeleteButton : managementButton} disabled:opacity-50`}>
    {pending ? (deleting ? "Deleting…" : "Saving…") : label}
  </button>;
}

export function DictionaryDialog({ kind, entry, mode, options, closeHref, triggerId, action }: {
  kind: DictionaryKind;
  entry?: Term | TermType;
  mode: "create" | "update" | "delete";
  options: Pick<TermType, "id" | "name">[];
  closeHref: string;
  triggerId: string;
  action: (form: FormData) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const close = () => router.replace(closeHref, { scroll: false });
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      document.getElementById(triggerId)?.focus({ preventScroll: true });
    };
  }, [triggerId]);

  const isTerm = kind === "terms";
  const item = isTerm ? "term" : "term type";
  const deleting = mode === "delete";
  const term = entry && "definition" in entry ? entry : undefined;
  return <dialog ref={dialog} data-dictionary-dialog aria-labelledby="dictionary-dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-[36rem] overflow-y-auto overscroll-contain rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-0 text-[#26211E] backdrop:bg-black/55">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#E6D9C9] bg-[#F3E7D7] px-5 py-3">
      <h2 id="dictionary-dialog-title" className="text-[17px] font-bold">{deleting ? "Delete" : mode === "update" ? "Edit" : "Add"} {item}</h2>
      <button type="button" aria-label="Close dialog" onClick={close}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]">
        <X aria-hidden size={16} />
      </button>
    </header>
    <form action={action} className="p-5 text-[13px]">
      <input type="hidden" name="operation" value={mode} />
      {entry && <input type="hidden" name="id" value={entry.id} />}
      {deleting ? <p className="[overflow-wrap:anywhere]">
        Delete <strong>{entry?.name}</strong>? {isTerm ? "This removes it from the dictionary." : "Types used by existing terms cannot be deleted."}
      </p> : <div className="grid gap-4 sm:grid-cols-2">
        <label className={isTerm ? "font-semibold" : "font-semibold sm:col-span-2"}>Name
          <input name="name" className={field} defaultValue={entry?.name} maxLength={isTerm ? 120 : 80}
            placeholder={isTerm ? "Term or phrase" : "Type name"} required autoFocus />
        </label>
        {isTerm && <>
          <label className="font-semibold">Term type
            <span className="relative mt-1 block">
              <select name="termTypeId" className={`${field} mt-0! appearance-none pr-10`} defaultValue={term?.term_type_id ?? ""} required>
                <option value="" disabled>Select a type</option>
                {options.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
              <ChevronDown aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#81766D]" />
            </span>
          </label>
          {!options.length && <p className={`${muted} sm:col-span-2`}>Add a type in <Link href="/term-types" className="underline">Term Types</Link> before saving a term.</p>}
          <label className="font-semibold sm:col-span-2">Definition
            <textarea name="definition" className={field} defaultValue={term?.definition} rows={3} maxLength={2000} required />
          </label>
          <label className="font-semibold sm:col-span-2">Example sentence
            <textarea name="exampleSentence" className={field} defaultValue={term?.example_sentence} rows={2} maxLength={1000} required />
          </label>
        </>}
      </div>}
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-[#E6D9C9] pt-4">
        <button type="button" onClick={close} className={secondaryButton}>Cancel</button>
        <Submit label={deleting ? "Confirm delete" : mode === "update" ? "Save Changes" : isTerm ? "Add Term" : "Add Term Type"}
          deleting={deleting} disabled={!deleting && isTerm && !options.length} />
      </div>
    </form>
  </dialog>;
}
