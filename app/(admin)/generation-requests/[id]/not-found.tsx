import Link from "next/link";
import { button, RequestPageFrame } from "../request-ui";

export default function GenerationRequestNotFound() {
  return (
    <RequestPageFrame>
      <h1 className="text-2xl font-bold">Generation request not found</h1>
      <p className="my-3 text-sm text-[#68584D]">Check the request ID or return to the list.</p>
      <Link href="/generation-requests" className={button}>Generation Requests</Link>
    </RequestPageFrame>
  );
}
