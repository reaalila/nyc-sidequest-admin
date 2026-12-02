"use client";

export default function LlmHistoryError({ retry }: { retry: () => void }) {
  return <main className="px-4 pb-8 sm:px-6 lg:px-8">
    <div role="alert" className="mx-auto max-w-6xl rounded-3xl border border-[#E7D9CA] bg-[#F8F0E5] p-6">
      <h1 className="text-2xl font-bold">Couldn’t load LLM history</h1>
      <button type="button" onClick={retry} className="mt-3 rounded-lg border border-[#DED2C5] bg-[#FFFBF5] px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#93533E]">Try again</button>
    </div>
  </main>;
}
