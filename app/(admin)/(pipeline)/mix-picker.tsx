"use client";

import { useState } from "react";
import type { Style } from "@/lib/itinerary-pipeline";
import { managementButton, muted, secondaryButton } from "../(llm)/llm-ui";
import { useFormStatus } from "react-dom";
import { matchesMixStyle } from "./mix-search";
import { field, TextField } from "./pipeline-ui";

function AddButton({ disabled, atLimit }: { disabled: boolean; atLimit: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={`${managementButton} disabled:opacity-50`} disabled={disabled || pending} aria-describedby={atLimit ? "mix-add-limit" : undefined}>
    {pending ? "Adding…" : "Add to Mix"}
  </button>;
}

export function MixPicker({ options, mixId, max, action }: {
  options: Style[]; mixId: string; max: number; action: (form: FormData) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const [count, setCount] = useState("1");
  const selectedOption = options.find((style) => style.id === selected);
  const matches = options.filter((style) => matchesMixStyle(style, search));

  return <form action={action} className="space-y-3">
    <input type="hidden" name="operation" value="add" />
    <input type="hidden" name="expected" value={mixId} />
    <input type="hidden" name="target" value={selectedOption?.id ?? ""} />
    <div className="space-y-2">
      <input type="search" aria-label="Search available styles by name or slug" className={field} value={search} onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} placeholder="Search styles by name or slug..." />
      <fieldset className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-[#E6D9C9] bg-[#FFFCF7] p-1">
        <legend className="sr-only">Available itinerary styles</legend>
        {matches.length ? matches.map((style) => <label key={style.id}
          className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-[#F3E7D7] ${selected === style.id ? "bg-[#F3E7D7]" : ""}`}>
          <input className="mt-1 accent-[#93533E]" type="radio" name="style-choice" checked={selected === style.id} onChange={() => setSelected(style.id)} />
          <span className="min-w-0 [overflow-wrap:anywhere]"><strong>{style.name}</strong> <span className={muted}>{style.slug}</span><span className={`block line-clamp-2 ${muted}`}>{style.description}</span></span>
        </label>) : <p className={`px-2 py-1.5 ${muted}`}>{search.trim() ? "No matching styles found." : "No styles are available to add."}</p>}
      </fieldset>
    </div>
      <TextField label="Itinerary Count"><input type="number" name="count" className={field} min={1} max={Math.max(1, max)} step={1}
        value={count} onChange={(event) => setCount(event.target.value)} required /></TextField>
    {max < 1 && <span id="mix-add-limit" className="sr-only">Remove a candidate before adding another itinerary.</span>}
    <div className="flex flex-wrap gap-2">
      <AddButton disabled={!selectedOption || max < 1} atLimit={max < 1} />
      <button type="button" className={secondaryButton} onClick={() => { setSearch(""); setSelected(""); setCount("1"); }}>Clear</button>
    </div>
  </form>;
}
