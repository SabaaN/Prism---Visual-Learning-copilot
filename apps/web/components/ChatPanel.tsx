import { Send, Sparkles } from "lucide-react";

const IDEAS = [
  "Explain why mass cancels in a pendulum",
  "Quiz me on gene expression",
  "What should I revise first?",
];

export default function ChatPanel() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl text-sage-900">Study chatbot</h1>
          <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-800">Coming soon</span>
        </div>
        <p className="max-w-[60ch] leading-relaxed text-slate-700">
          A study buddy for questions that come up while you learn. It will stay on study topics, and it will know about
          the pages you uploaded and the topics you find hard.
        </p>
      </div>

      <div className="rounded-3xl border bg-ivory-50/70 p-5 sm:p-6">
        <p className="mb-4 text-xs font-medium text-slate-600">Preview of what it will look like</p>
        <div className="space-y-3">
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-wine-600 px-4 py-3 text-ivory-50">
            Why doesn&apos;t the mass of the bob change the period?
          </div>
          <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-sage-100 px-4 py-3 text-sage-900">
            The restoring force and the inertia both scale with mass, so it cancels out of the equation of motion.
            Try doubling the mass in your simulation and watch the period stay put.
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {IDEAS.map((i) => (
            <span key={i} className="inline-flex items-center gap-1.5 rounded-full border border-sage-300 px-3 py-1.5 text-sm text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-sage-600" aria-hidden="true" />{i}
            </span>
          ))}
        </div>
        <form className="mt-5 flex items-center gap-2" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="chat-input" className="sr-only">Ask a study question</label>
          <input id="chat-input" disabled placeholder="Study questions will open here soon"
                 className="min-w-0 flex-1 rounded-full border bg-ivory-100 px-5 py-3 text-sm placeholder:text-slate-500 disabled:cursor-not-allowed" />
          <button disabled aria-label="Send" className="grid h-11 w-11 place-items-center rounded-full bg-wine-600 text-ivory-50 disabled:opacity-50">
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
