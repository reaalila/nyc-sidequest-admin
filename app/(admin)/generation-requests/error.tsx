"use client";

import Link from "next/link";
import { button } from "./request-ui";

export default function GenerationRequestsError({ retry }: { retry: () => void }) {
  return (
    <main className="px-4 pb-8 sm:px-6 lg:px-8">
      <div role="alert" className="mx-auto max-w-6xl rounded-3xl border border-[#E7D9CA] bg-[#F8F0E5] p-6">
        <h1 className="text-2xl font-bold">Couldn’t load generation history</h1>
        <p className="my-3 text-sm text-[#68584D]">Try again or return to the request list.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={retry} className={button}>Try again</button>
          <Link href="/generation-requests" className={button}>Sidequest Requests</Link>
        </div>
      </div>
    </main>
  );
}
