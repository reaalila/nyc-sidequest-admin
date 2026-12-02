import type { ReactNode } from "react";
import { managementButton, secondaryButton } from "../(llm)/llm-ui";
import Link from "next/link";

export const field = "mt-1 block w-full rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-3 py-2 text-[13px] font-normal outline-none focus:border-[#C58469]";
export const panel = "min-w-0 rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] p-4";
export const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] text-[#352D28] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]";
export const pill = "rounded-full bg-[#F3E7D7] px-2 py-1 text-xs font-semibold text-[#68584D]";

const messages = new Map([
  ["saved", "Configuration saved."], ["duplicate", "That style slug or mix membership already exists."],
  ["duplicate-style-name", "A style with that name already exists. Enter a different Style Name."],
  ["duplicate-style-slug", "That slug is already in use. Enter a different Slug."],
  ["invalid-style-slug", "Enter a slug of up to 80 lowercase letters or numbers, separated by single hyphens."],
  ["in-use", "This style cannot be removed because an itinerary mix, generation record, or curated example references it."],
  ["archived", "Style archived. Its historical records were preserved."],
  ["stale", "This configuration changed. Review the current version and try again."],
  ["candidate-limit", "A mix can generate at most seven itineraries. Reduce the count or remove another style."],
  ["replacement-unavailable", "Style replacement requires the Mix replacement function to be installed."],
  ["activated", "The saved draft is now active."],
  ["already-active", "This draft is already active."],
  ["activation-invalid", "Activation requires one to seven candidates with valid styles and pinned chains."],
  ["activation-stale", "The active mix or saved draft changed. Review the current versions and try again."],
  ["activation-failed", "Unable to confirm activation. Check the active version before trying again."],
  ["invalid", "Check the required fields and try again."], ["failed", "Unable to save the configuration."],
]);

export function PipelineMessage({ result }: { result: string | string[] | undefined }) {
  const message = typeof result === "string" ? messages.get(result) : undefined;
  return message && <p role="status" className="mb-4 rounded-xl border border-[#E6D9C9] bg-[#FFFCF7] px-3 py-2 text-sm">{message}</p>;
}

export function EditorActions({ closeHref, submit, leadingAction }: {
  closeHref: string; submit: string; leadingAction?: ReactNode;
}) {
  const actions = <>
    <Link scroll={false} href={closeHref} className={secondaryButton}>Cancel</Link>
    <button type="submit" className={managementButton}>{submit}</button>
  </>;
  return <div className={`mt-4 flex flex-wrap gap-2 border-t border-[#E6D9C9] pt-4 ${leadingAction ? "items-center justify-between" : "justify-end"}`}>
    {leadingAction ? <>{leadingAction}<div className="ml-auto flex flex-wrap gap-2">{actions}</div></> : actions}
  </div>;
}

export function TextField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0 text-[13px] font-semibold">{label}{children}</label>;
}
