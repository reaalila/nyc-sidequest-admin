import { formatDateTime } from "@/lib/admin-dates";
import type { ReactNode } from "react";

export const panel = "min-w-0 rounded-2xl border border-[#E7D9CA] bg-[#FFFBF5] p-4 sm:p-5";
export const button = "inline-flex items-center justify-center gap-2 rounded-lg border border-[#DED2C5] bg-[#FFFBF5] px-3 py-2 text-sm font-semibold text-[#514139] hover:border-[#C58469] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93533E]";

export function RequestPageFrame({ children }: { children: ReactNode }) {
  return (
    <main className="min-w-0 px-4 pb-8 text-[#26211E] sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl rounded-3xl border border-[#E7D9CA] bg-[#F8F0E5] p-4 sm:p-6">
        {children}
      </div>
    </main>
  );
}

export function statusLabel(status: string) {
  return status.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

export function StatusBadge({ status }: { status: string }) {
  const colors = {
    succeeded: "bg-[#E0EBDB] text-[#325735]",
    accepted: "bg-[#E0EBDB] text-[#325735]",
    running: "bg-[#E8E8F4] text-[#454574]",
    partially_succeeded: "bg-[#F7E9C9] text-[#654A18]",
    interrupted: "bg-[#F7E9C9] text-[#654A18]",
  };
  return (
    <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${colors[status as keyof typeof colors] ?? "bg-[#F4DFD8] text-[#803D2C]"}`}>
      {statusLabel(status)}
    </span>
  );
}

export function RequestTime({ value }: { value: string | null }) {
  const label = formatDateTime(value, "");
  return label && value ? <time dateTime={value}>{label}</time> : "—";
}

export function formatDuration(ms: number | null) {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function elapsed(start: string, finish: string | null) {
  return formatDuration(finish ? Date.parse(finish) - Date.parse(start) : null);
}

export function Payload({ label, value, initiallyOpen }: { label: string; value: unknown; initiallyOpen?: boolean }) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return (
    <details open={initiallyOpen} className="rounded-lg border border-[#E7D9CA] bg-[#FAF5EB]">
      <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#93533E]">
        {label}
      </summary>
      <pre tabIndex={0} aria-label={label} className="max-h-80 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] border-t border-[#E7D9CA] px-3 py-3 font-mono text-xs leading-relaxed text-[#514139]">
        {value == null || text === "" ? "No value recorded." : text}
      </pre>
    </details>
  );
}

export function RecordedError({ code, message }: { code: string | null; message: string | null }) {
  if (!code && !message) return null;
  return (
    <div className="rounded-lg border border-[#E8C6BB] bg-[#FBEEE9] px-3 py-2 text-sm text-[#803D2C] [overflow-wrap:anywhere]">
      {code && <code className="font-semibold">{code}</code>}
      {message && <p className="whitespace-pre-wrap">{message}</p>}
    </div>
  );
}
