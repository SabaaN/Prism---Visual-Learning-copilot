"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, BookOpenCheck, ImageIcon, LoaderCircle, Sprout, Trash2 } from "lucide-react";
import { API, studentId } from "@/lib/api";

type Source = { id: string; kind: "image" | "memory"; text: string };
type Msg =
  | { role: "user"; text: string }
  | { role: "tutor"; text: string; refused?: boolean; grounded?: boolean; sources?: Source[]; warnings?: string[] }
  | { role: "error"; text: string };

const STARTERS_IMAGE = ["What does this image show?", "Explain it step by step", "What should I revise next?"];
const STARTERS_MEMORY = ["What should I revise next?", "Which topics do I find hard?", "How am I doing this week?"];

function SourceChips({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-medium text-wine-700">Where this came from ({sources.length})</summary>
      <ul className="mt-2 space-y-1.5">
        {sources.map((s) => (
          <li key={s.id} className="flex items-start gap-2 rounded-lg bg-ivory-100 px-2.5 py-1.5 text-slate-700">
            {s.kind === "image"
              ? <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" aria-label="From your image" />
              : <Sprout className="mt-0.5 h-4 w-4 shrink-0 text-wine-700" aria-label="From your progress" />}
            <span>{s.text.replace(/^(label in the image|note|flashcard|description): /, "")}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function ChatPanel({ file }: { file: File | null }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const starters = file ? STARTERS_IMAGE : STARTERS_MEMORY;

  // a new image means a new conversation: the tutor must never mix two images
  const fileKey = file ? `${file.name}:${file.size}:${file.lastModified}` : "";
  useEffect(() => { setMsgs([]); }, [fileKey]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [msgs, busy]);

  async function send(q: string) {
    q = q.trim();
    if (!q || busy) return;
    const history = msgs
      .filter((m): m is Extract<Msg, { role: "user" | "tutor" }> => m.role !== "error")
      .slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setText(""); setBusy(true);
    try {
      const form = new FormData();
      if (file) form.append("file", file);
      form.append("message", q);
      form.append("history", JSON.stringify(history));
      const res = await fetch(`${API}/chat?student_id=${studentId()}`, { method: "POST", body: form });
      if (!res.ok) {
        const detail = (await res.json().catch(() => null))?.detail;
        throw new Error(res.status === 429 ? "The free model is rate limited. Wait about a minute and ask again."
          : typeof detail === "string" ? detail : "Something went wrong. Please try again.");
      }
      const d = await res.json();
      setMsgs((m) => [...m, { role: "tutor", text: d.answer, refused: d.refused, grounded: d.grounded, sources: d.sources, warnings: d.warnings }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "error", text: e instanceof TypeError ? "Could not reach the Prism backend. Check that it is running." : (e as Error).message }]);
    } finally { setBusy(false); boxRef.current?.focus(); }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-3xl border border-slate-200/70 bg-ivory-50/70 p-5 sm:p-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl text-sage-900 sm:text-4xl">Chatbot</h1>
        <p className="max-w-[60ch] leading-relaxed text-slate-700">
          Ask about the image you uploaded or your own progress. I only answer from those, and I show you where each answer came from.
        </p>
      </div>

      <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
        <BookOpenCheck className="h-4 w-4 text-sage-700" aria-hidden="true" />
        Answering from:
        <span className="rounded-full bg-sage-100 px-2.5 py-0.5 font-medium text-sage-900">{file ? file.name : "no image yet"}</span>
        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-medium text-rose-800">your progress</span>
      </p>

      <div role="log" aria-live="polite" aria-label="Conversation"
           className="flex min-h-64 flex-col gap-3 rounded-2xl border bg-ivory-50 p-4">
        {msgs.length === 0 && (
          <div className="m-auto max-w-[44ch] space-y-3 py-6 text-center">
            <p className="text-slate-700">
              {file ? "Your image is ready. What would you like to understand?" : "Upload an image on the Introduction tab to ask about it. For now I can talk about your progress."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {starters.map((s) => (
                <button key={s} className="btn-quiet !px-3 !py-1.5 text-sm" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-wine-600 px-4 py-2.5 text-ivory-50">{m.text}</div>
          ) : m.role === "error" ? (
            <div key={i} role="alert" className="max-w-[85%] self-start rounded-2xl bg-rose-50 px-4 py-2.5 text-rose-900">{m.text}</div>
          ) : (
            <div key={i} className={`max-w-[92%] self-start rounded-2xl rounded-bl-md px-4 py-3 ${m.refused ? "bg-ivory-200 text-slate-800" : "bg-sage-100 text-sage-900"}`}>
              <p className="leading-relaxed">{m.text}</p>
              {m.warnings?.map((w) => <p key={w} className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-sm text-rose-900">{w}</p>)}
              {m.sources && <SourceChips sources={m.sources} />}
            </div>
          ),
        )}
        {busy && (
          <p role="status" className="flex items-center gap-2 self-start text-sm text-slate-600">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Checking your material…
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <label htmlFor="chat-input" className="sr-only">Ask a question</label>
        <textarea id="chat-input" ref={boxRef} rows={1} maxLength={500} value={text} disabled={busy}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
                  placeholder={file ? "Ask about your image…" : "Ask about your progress…"}
                  className="min-h-11 flex-1 resize-none rounded-xl border bg-ivory-50 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-wine-500" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send"
                className="btn-primary !h-11 !w-11 shrink-0 !p-0 disabled:opacity-50">
          <ArrowUp className="mx-auto h-5 w-5" aria-hidden="true" />
        </button>
      </form>

      <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
        <p>Answers come only from your image and progress. Numbers are checked against them.</p>
        {msgs.length > 0 && (
          <button className="flex items-center gap-1 font-medium text-wine-700 underline" onClick={() => setMsgs([])}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear
          </button>
        )}
      </div>
    </div>
  );
}
