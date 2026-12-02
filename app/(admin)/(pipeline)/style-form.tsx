import Link from "next/link";
import { secondaryButton } from "../(llm)/llm-ui";
import type { Style } from "@/lib/itinerary-pipeline";
import { saveStyle } from "./pipeline-actions";
import { StyleIdentityFields } from "./style-identity-fields";
import { EditorActions, field, TextField } from "./pipeline-ui";

export function StyleForm({ operation, style, closeHref, fromSteps = false, reservedSlugs = [], archiveHref }: {
  operation: "create" | "duplicate" | "update";
  style?: Style;
  closeHref: string;
  fromSteps?: boolean;
  reservedSlugs?: string[];
  archiveHref?: string;
}) {
  const duplicating = operation === "duplicate";
  return <form action={saveStyle} className="space-y-3">
    <input type="hidden" name="operation" value={operation} />
    {style && <input type="hidden" name="target" value={style.id} />}
    {fromSteps && <input type="hidden" name="source" value="steps" />}
    {operation === "update"
      ? <TextField label="Style Name"><input name="name" className={field} defaultValue={style?.name} maxLength={120} required /></TextField>
      : <StyleIdentityFields initialName={duplicating ? `${style?.name.slice(0, 113).trimEnd()} (Copy)` : ""} reservedSlugs={reservedSlugs} />}
    <TextField label="Description"><textarea name="description" className={field} defaultValue={style?.description} maxLength={800} rows={2} required /></TextField>
    {operation === "create" && <>
      <TextField label="Generate Itinerary Instructions"><textarea name="draft" className={field} maxLength={4000} rows={3} required /></TextField>
      <TextField label="Review Itinerary Instructions"><textarea name="review" className={field} maxLength={4000} rows={3} required /></TextField>
    </>}
    <EditorActions closeHref={closeHref} leadingAction={archiveHref && <Link scroll={false}
      href={archiveHref} className={`${secondaryButton} border-[#D9B3AA] text-[#853F32] hover:bg-[#FBEEE9]`}>Archive Style</Link>}
      submit={operation === "update" ? "Save Changes" : duplicating ? "Duplicate Style" : "Add Style"} />
  </form>;
}
