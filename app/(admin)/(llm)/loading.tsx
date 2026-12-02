import { RequestPageFrame } from "../generation-requests/request-ui";

export default function LoadingLlmHistory() {
  return <RequestPageFrame>
    <p role="status" className="text-sm text-[#68584D]">Loading LLM history…</p>
    <div aria-hidden="true" className="mt-4 h-40 rounded-xl bg-[#EFE2D4] motion-safe:animate-pulse" />
  </RequestPageFrame>;
}
