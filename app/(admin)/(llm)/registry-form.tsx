"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, X } from "lucide-react";
import { useFormStatus } from "react-dom";
import type { Model, Provider, RegistryKind } from "@/lib/llm-registry";
import { suggestProviderKey } from "@/lib/provider-key";
import { managementButton, muted, secondaryButton } from "./llm-ui";

const field = "mt-1.5 h-10 w-full rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3.5 text-[13px] font-normal text-[#26211E] outline-none transition-colors placeholder:text-[#A69A90] hover:border-[#C58469] focus:border-[#C58469]";
const dangerButton = "inline-flex h-10 items-center justify-center rounded-xl border border-[#C58469] px-4 text-[12px] font-semibold text-[#733F31] hover:bg-[#F3E7D7] focus-visible:outline-2 focus-visible:outline-[#93533E] disabled:opacity-40";

function Submit({ label, pendingLabel, className, disabled = false }: {
  label: string; pendingLabel: string; className: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending || disabled}>{pending ? pendingLabel : label}</button>;
}

export function RegistryForm({ kind, selected, providers, modelUsage, providerDeleteBlock, action, cancelHref, triggerId, errorMessage }: {
  kind: RegistryKind;
  selected?: Model | Provider;
  providers: Provider[];
  providerDeleteBlock?: string;
  modelUsage?: { inUse: boolean; temperatureLocked: boolean; unavailable?: boolean };
  action: (form: FormData) => Promise<void>;
  cancelHref: string;
  triggerId: string;
  errorMessage?: string;
}) {
  const model = selected && "provider_id" in selected ? selected : undefined;
  const provider = selected && "provider_key" in selected ? selected : undefined;
  const providerKeyLocked = Boolean(provider && providerDeleteBlock);
  const locked = Boolean(model && modelUsage?.inUse);
  const deleteBlock = providerDeleteBlock ?? (locked
    ? modelUsage?.unavailable ? "Unable to verify model usage. Try again before deleting this model."
      : "This model cannot be deleted because it is referenced by existing records."
    : undefined);
  const temperatureLocked = Boolean(model && modelUsage?.temperatureLocked);
  const temperature = model?.supports_temperature == null ? "unknown" : model.supports_temperature ? "yes" : "no";
  const modelProvider = providers.find(({ id }) => id === model?.provider_id);
  const isModel = kind === "models";
  const [name, setName] = useState(selected?.name ?? "");
  const [customKey, setCustomKey] = useState<string | null>(null);
  const editor = useRef<HTMLDialogElement>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const close = () => router.replace(cancelHref, { scroll: false });

  useEffect(() => {
    const dialog = editor.current;
    const active = document.activeElement;
    const previousFocus = active instanceof HTMLElement && active.id.startsWith(triggerId) ? active : null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      const target = previousFocus?.isConnected ? previousFocus : document.getElementById(triggerId);
      target?.focus({ preventScroll: true });
    };
  }, [triggerId]);

  return <dialog ref={editor} data-registry-dialog aria-labelledby="registry-editor-title"
    onCancel={(event) => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      close();
    }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-[36rem] overflow-y-auto overscroll-contain rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-0 text-[13px] text-[#26211E] backdrop:bg-black/55">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#E6D9C9] bg-[#F3E7D7] px-5 py-3">
      <h2 id="registry-editor-title" className="text-[17px] font-bold">{selected ? "Edit" : "Add"} {isModel ? "model" : "provider"}</h2>
      <button type="button" aria-label="Close editor" onClick={close}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]">
        <X aria-hidden size={16} />
      </button>
    </header>
    <form action={action} className="p-4 sm:p-5">
      {errorMessage && <p role="alert" className="mb-4 rounded-lg border border-[#E6D9C9] bg-[#F3E7D7] px-3 py-2 text-[#733F31]">{errorMessage}</p>}
      <input type="hidden" name="operation" value={selected ? "update" : "create"} />
      {selected && <input type="hidden" name="id" value={selected.id} />}
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <label className="min-w-0 font-semibold">Name
          <input className={field} name="name" value={name} onChange={(event) => setName(event.target.value)}
            placeholder={isModel ? "Model display name" : "Provider display name"} maxLength={120} required autoFocus />
        </label>
        {isModel ? <>
          <label className="min-w-0 font-semibold">Provider
            {locked ? <>
              <input className={`${field} bg-[#F8F0E5]`} readOnly value={modelProvider ? `${modelProvider.name} (${modelProvider.provider_key})` : model?.provider_id}
                aria-describedby={modelUsage?.unavailable ? undefined : "model-identity-lock"} />
              <input type="hidden" name="providerId" value={model?.provider_id} />
            </> : <span className="relative mt-1.5 block">
              <select className={`${field} mt-0! appearance-none pr-10`} name="providerId" defaultValue={model?.provider_id ?? ""} required>
                <option value="" disabled>Select a provider</option>
                {providers.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} ({entry.provider_key})</option>)}
              </select>
              <ChevronDown aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#81766D]" />
            </span>}
            {!providers.length && <span className={`mt-1.5 block ${muted}`}>Add a registered provider before creating a model.</span>}
          </label>
          <label className="min-w-0 font-semibold">Provider model ID
            <input className={`${field} ${locked ? "bg-[#F8F0E5]" : ""}`} name="providerModelId" defaultValue={model?.provider_model_id}
              placeholder={model ? "Exact model identifier from the provider" : "Enter provider model ID"} maxLength={200} required readOnly={locked}
              aria-describedby={locked ? (modelUsage?.unavailable ? undefined : "model-identity-lock") : model ? "model-id-help" : undefined} />
            {model && !locked && <span id="model-id-help" className={`mt-1.5 block font-normal ${muted}`}>Use the exact identifier accepted by the provider.</span>}
          </label>
          <label className="min-w-0 font-semibold">Temperature supported
            {temperatureLocked ? <>
              <input className={`${field} bg-[#F8F0E5]`} readOnly value={temperature === "yes" ? "Yes" : temperature === "no" ? "No" : "Unknown"}
                aria-describedby={modelUsage?.unavailable ? undefined : "model-temperature-lock"} />
              <input type="hidden" name="temperature" value={temperature} />
            </> : <span className="relative mt-1.5 block">
              <select className={`${field} mt-0! appearance-none pr-10`} name="temperature" defaultValue={temperature}>
                <option value="unknown">Unknown</option><option value="yes">Yes</option><option value="no">No</option>
              </select>
              <ChevronDown aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#81766D]" />
            </span>}
          </label>
          {locked && <p className={`sm:col-span-2 ${muted}`}>
            {modelUsage?.unavailable ? "Unable to verify model usage. Try again before saving or deleting this model." : <>
              <span id="model-identity-lock" className="block">Provider and model ID cannot be changed while this model is in use.</span>
              {temperatureLocked && <span id="model-temperature-lock" className="mt-1 block">Temperature support cannot change because a prompt-chain step has a configured temperature.</span>}
            </>}
          </p>}
        </> : <label className="min-w-0 font-semibold">Provider key
          <input className={`${field} ${providerKeyLocked ? "bg-[#F8F0E5]" : ""}`} name={providerKeyLocked ? undefined : "providerKey"}
            value={providerKeyLocked ? provider?.provider_key : customKey ?? provider?.provider_key ?? suggestProviderKey(name)}
            onChange={(event) => setCustomKey(event.target.value)} readOnly={providerKeyLocked}
            placeholder="lowercase-provider-key" maxLength={64} pattern="[a-z][a-z0-9_\x2d]*"
            required={!providerKeyLocked} aria-describedby={provider ? undefined : "provider-key-help"} />
          {!provider && <span id="provider-key-help" className={`mt-1.5 block font-normal ${muted}`}>
            Unique internal identifier.
          </span>}
        </label>}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#E6D9C9] pt-4">
        {selected && <button type="button" className={`${dangerButton} mr-auto`} disabled={Boolean(deleteBlock)} aria-describedby={deleteBlock ? "registry-delete-lock" : undefined} onClick={() => confirmation.current?.showModal()}>Delete {isModel ? "model" : "provider"}</button>}
        <button type="button" className={secondaryButton} onClick={close}>Cancel</button>
        <Submit label={selected ? "Save Changes" : isModel ? "Save Model" : "Save Provider"} pendingLabel="Saving…" className={`${managementButton} disabled:opacity-40`} disabled={isModel && (!providers.length || modelUsage?.unavailable)} />
      </div>
      {deleteBlock && <p id="registry-delete-lock" className={`mt-2 ${muted}`}>{deleteBlock}</p>}
    </form>
    {selected && !deleteBlock && <dialog ref={confirmation} aria-labelledby="registry-delete-title" aria-describedby="registry-delete-description"
      className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-h-[85dvh] max-w-sm overflow-y-auto overscroll-contain rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-5 text-[#26211E] backdrop:bg-black/55">
      <h3 id="registry-delete-title" className="text-[15px] font-bold">Delete {isModel ? "model" : "provider"}?</h3>
      <p id="registry-delete-description" className="mt-2">Remove <strong className="[overflow-wrap:anywhere]">{selected.name}</strong> from the registry? Entries in use cannot be deleted.</p>
      <form action={action} className="mt-5 flex flex-wrap justify-end gap-2" onSubmit={() => confirmation.current?.close()}>
        <input type="hidden" name="operation" value="delete" />
        <input type="hidden" name="id" value={selected.id} />
        <button type="button" className={secondaryButton} onClick={() => confirmation.current?.close()}>Cancel</button>
        <Submit label="Confirm delete" pendingLabel="Deleting…" className={dangerButton} />
      </form>
    </dialog>}
  </dialog>;
}
