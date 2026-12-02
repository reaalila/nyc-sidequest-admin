"use client";

import { useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { TraceSearch } from "../(llm)/llm-ui";

export function ExampleFilters({ path, q, style, options }: {
  path: string;
  q: string;
  style: string;
  options: { id: string; name: string }[];
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const input = form.current?.elements.namedItem("q");
    if (input instanceof HTMLInputElement && document.activeElement !== input && !timer.current) input.value = q;
  }, [q]);

  function apply() {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (!form.current) return;
    const fields = new FormData(form.current);
    const search = String(fields.get("q") ?? "").trim();
    const selected = String(fields.get("style") ?? "");
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (selected) params.set("style", selected);
    router.replace(params.size ? `${path}?${params}` : path, { scroll: false });
  }

  return <form ref={form} action={path} role="search" className="grid gap-2"
    onChange={(event) => {
      if (event.target instanceof HTMLSelectElement) return apply();
      clearTimeout(timer.current);
      timer.current = setTimeout(apply, 350);
    }}
    onSubmit={(event) => { event.preventDefault(); apply(); }}>
    <TraceSearch q={q} placeholder="Search Sidequest examples..." />
    <div className="relative min-w-0">
      <select key={style} name="style" aria-label="Itinerary Style" defaultValue={style}
        className="h-10 w-full min-w-0 appearance-none rounded-xl border border-[#DED2C5] bg-[#FFFCF7] pl-3 pr-10 text-[13px] text-[#26211E] outline-none transition-colors hover:border-[#C58469] focus:border-[#C58469]">
        <option value="">All styles</option>
        {style && !options.some(({ id }) => id === style) && <option value={style}>Selected style</option>}
        {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      <ChevronDown aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#81766D]" />
    </div>
  </form>;
}
