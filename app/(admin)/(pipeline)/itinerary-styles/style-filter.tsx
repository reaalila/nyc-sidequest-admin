"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";

export function StyleFilter({ path, value, options }: {
  path: string;
  value: string;
  options: { id: string; name: string }[];
}) {
  const router = useRouter();
  return <div className="relative min-w-0 w-full sm:max-w-xs">
    <select aria-label="Filter itinerary styles" value={value}
      onChange={(event) => {
        const id = event.currentTarget.value;
        router.replace(id ? `${path}?${new URLSearchParams({ filter: id })}` : path, { scroll: false });
      }}
      className="h-10 w-full appearance-none rounded-xl border border-[#DED2C5] bg-[#FFFCF7] pl-3 pr-10 text-[13px] text-[#26211E] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#93533E]">
      <option value="">All styles</option>
      {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select>
    <ChevronDown aria-hidden size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#81766D]" />
  </div>;
}
