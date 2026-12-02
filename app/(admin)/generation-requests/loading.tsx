import { RequestPageFrame } from "./request-ui";

export default function LoadingGenerationRequests() {
  return (
    <RequestPageFrame>
      <p role="status" className="text-sm font-semibold text-[#68584D]">Loading generation history…</p>
      <div aria-hidden="true" className="mt-4 h-48 rounded-2xl bg-[#EFE2D4] motion-safe:animate-pulse" />
    </RequestPageFrame>
  );
}
