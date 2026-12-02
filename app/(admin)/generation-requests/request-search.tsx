"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { TraceSearch } from "../(llm)/llm-ui";

export function RequestSearch({
  search, path = "/generation-requests", placeholder = "Search by request ID, user name, or profile ID...",
  className = "mb-4 flex", preservedParams,
}: { search: string; path?: string; placeholder?: string; className?: string; preservedParams?: Record<string, string> }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const input = form.current?.elements.namedItem("q");
    if (input instanceof HTMLInputElement && document.activeElement !== input && !timer.current) {
      input.value = search;
    }
  }, [search]);

  function navigate(value: string) {
    clearTimeout(timer.current);
    timer.current = undefined;
    const query = value.trim();
    const params = new URLSearchParams(preservedParams);
    if (query) params.set("q", query);
    const target = params.size ? `${path}?${params}` : path;
    router.replace(target, { scroll: false });
  }

  return <form ref={form} action={path} role="search" className={className}
    onChange={(event) => {
      if (!(event.target instanceof HTMLInputElement)) return;
      const value = event.target.value;
      clearTimeout(timer.current);
      if (!value.trim()) navigate(value);
      else timer.current = setTimeout(() => navigate(value), 200);
    }}
    onSubmit={(event) => {
      event.preventDefault();
      const value = new FormData(event.currentTarget).get("q");
      if (typeof value === "string") navigate(value);
    }}>
    <TraceSearch q={search} placeholder={placeholder} />
    {Object.entries(preservedParams ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
  </form>;
}
