import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";

export const traceLink = "rounded-sm font-semibold text-[#26211E] transition-colors hover:text-[#9B6853] focus-visible:outline-2 focus-visible:outline-[#93533E]";
export const traceIdLink = "rounded-sm text-[#81766D] transition-colors hover:text-[#9B6853] focus-visible:outline-2 focus-visible:outline-[#93533E]";
export const muted = "text-xs text-[#68584D]";
export const managementButton = "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#352B26] px-4 text-[12px] font-semibold text-[#FFFCF7] transition-colors hover:bg-[#57433A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C58469]";
export const secondaryButton = "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#DED2C5] bg-[#FFFCF7] px-4 text-[12px] font-semibold text-[#352D28] transition-colors hover:border-[#C58469] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C58469]";
const searchField = "h-10 w-full rounded-xl border border-[#DED2C5] bg-[#FFFCF7] pl-10 pr-4 text-[13px] text-[#26211E] outline-none transition-colors placeholder:text-[#A69A90] hover:border-[#C58469] focus:border-[#C58469]";
const pageButton = "flex h-8 w-8 items-center justify-center rounded-lg border border-[#DED2C5] bg-[#FFFCF7] transition-colors hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-[#C58469]";

export function ManagementFrame({ children }: { children: ReactNode }) {
  return <main className="min-h-full min-w-0 bg-[#FAF5EB] px-4 pb-6 pt-0 text-[#26211E] sm:px-6 lg:px-8">
    <div className="mx-auto w-full max-w-6xl rounded-[24px] border border-[#E7D9CA] bg-[#F8F0E5] p-5 sm:p-6 lg:p-7">{children}</div>
  </main>;
}

export function TraceHeading({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
    <div>
      <h1 className="text-[30px] font-bold tracking-[-0.045em] sm:text-[34px]">{title}</h1>
      {children && <p className="mt-1.5 text-[14px] text-[#81766D]">{children}</p>}
    </div>
    {action}
  </header>;
}

export function TraceTable({ label, headings, children, scroll = false, tableClassName = "min-w-[42rem]" }: { label: string; headings: string[]; children: ReactNode; scroll?: boolean; tableClassName?: string }) {
  return <div role="region" aria-label={`${label} table`} tabIndex={0} className={`min-w-0 overflow-auto rounded-[18px] border border-[#E6D9C9] bg-[#FFFCF7] focus-visible:outline-2 focus-visible:outline-[#93533E] ${scroll ? "max-h-[440px]" : ""}`}>
    <table aria-label={label} className={`w-full border-collapse text-left text-[13px] [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle ${tableClassName}`}>
      <thead className={`bg-[#F3E7D7] text-[12px] ${scroll ? "sticky top-0 z-10" : ""}`}>
        <tr className="border-b border-[#E6D9C9]">{headings.map((heading) => <th scope="col" key={heading} className="px-4 py-3 font-semibold">{heading}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-[#E7D9CA] [&_tr:hover]:bg-[#FAF2E8]">{children}</tbody>
    </table>
  </div>;
}

export function TraceSearch({ q, placeholder, value, onChange }: {
  q: string; placeholder: string; value?: string; onChange?: (value: string) => void;
}) {
  return <div className="relative min-w-[min(100%,16rem)] flex-1">
      <Search aria-hidden size={17} strokeWidth={1.8} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9C8A7C]" />
      <input aria-label="Search" type="search" name="q" defaultValue={value === undefined ? q : undefined} value={value} onChange={onChange ? (event) => onChange(event.currentTarget.value) : undefined} maxLength={120} placeholder={placeholder} className={searchField} />
  </div>;
}

export function TracePagination({ count, page, pageSize, size, href, showCount = true }: {
  count: number; page: number; pageSize: number; size: number; href: (page: number) => string; showCount?: boolean;
}) {
  if (!size) return null;
  const offset = (page - 1) * pageSize;
  const totalPages = Math.ceil(count / pageSize);
  if (!showCount && totalPages <= 1) return null;
  return <nav aria-label="Result pages" className={`mt-4 flex flex-wrap items-center gap-3 ${showCount ? "justify-between" : "justify-end"}`}>
    {showCount && <p className="text-[11px] text-[#81766D]">Showing {offset + 1}–{offset + size} of {count}</p>}
    {totalPages > 1 && <div className="flex items-center gap-2">
      {page > 1
        ? <Link aria-label="Previous page" className={pageButton} href={href(page - 1)}><ArrowLeft aria-hidden size={15} /></Link>
        : <span aria-hidden className={`${pageButton} opacity-40`}><ArrowLeft size={15} /></span>}
      <span aria-current="page" className="min-w-[82px] text-center text-[11px] font-medium tabular-nums text-[#70665E]">Page {page} of {totalPages}</span>
      {page < totalPages
        ? <Link aria-label="Next page" className={pageButton} href={href(page + 1)}><ArrowRight aria-hidden size={15} /></Link>
        : <span aria-hidden className={`${pageButton} opacity-40`}><ArrowRight size={15} /></span>}
    </div>}
  </nav>;
}

export function TraceId({ id }: { id: string }) {
  return <span title={id} className="font-mono text-xs">{id.slice(0, 8)}<span aria-hidden="true">…</span><span className="sr-only">{id.slice(8)}</span></span>;
}

export function EmptyTrace({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-[#E7D9CA] bg-[#FFFBF5] p-4 text-sm text-[#68584D]">{children}</p>;
}

export function responseModalHref(path: string, id: string) {
  const [base, query] = path.split("?");
  const params = new URLSearchParams(query);
  params.set("response", id);
  return `${base}?${params}`;
}

export function TraceProfile({ id, profiles }: {
  id: string | null | undefined;
  profiles: ReadonlyMap<string, { first_name: string | null; last_name: string | null }>;
}) {
  if (!id) return <span>—</span>;
  const profile = profiles.get(id);
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
  return <span className="block">
    {name && <span className="block font-semibold">{name}</span>}
    <TraceId id={id} />
  </span>;
}
