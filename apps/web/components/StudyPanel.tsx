"use client";
import { useCallback, useEffect, useState } from "react";
import RichText from "@/components/RichText";
import TracePanel, { TraceStep } from "@/components/TracePanel";
import { API, studentId, getMemory, postEvent } from "@/lib/api";

type Card = { q: string; a: string; topic: string; focus: boolean };
type Question = { q: string; options: string[]; answer: number; explanation: string; topic: string; focus: boolean };
type Pack = {
  title: string; notes: string[]; flashcards: Card[]; questions: Question[];
  qa: { ungrounded_numbers: string[]; dropped: number }; trace: TraceStep[];
  weak_topics: string[]; deck_added: number; provider: string; cached: boolean;
};
type Due = { id: number; q: string; a: string; topic: string; interval: number; focus: boolean };
type Stats = { total: number; due: number; next_due: string | null };
type Grade = "again" | "hard" | "good" | "easy";

export default function StudyPanel({ file, onMemoryChange }: { file: File | null; onMemoryChange: () => void }) {
  const [pack, setPack] = useState<Pack | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [due, setDue] = useState<Due[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [reveal, setReveal] = useState(false);
  const [last, setLast] = useState("");
  const [weak, setWeak] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`${API}/review/due?student_id=${studentId()}`);
      if (r.ok) { const j = await r.json(); setDue(j.due); setStats(j.stats); setReveal(false); }
    } catch { /* backend offline */ }
    setWeak((await getMemory()).weak);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function generate() {
    if (!file) return;
    setLoading(true); setError(""); setFlipped({}); setPicked({});
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch(`${API}/study?student_id=${studentId()}`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json()).detail ?? res.statusText);
      setPack(await res.json());
      await refresh();
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }

  function pick(qi: number, oi: number) {
    if (!pack || picked[qi] !== undefined) return;
    setPicked({ ...picked, [qi]: oi });
    if (oi !== pack.questions[qi].answer) {
      postEvent(pack.questions[qi].topic, "quiz_miss").then(() => { refresh(); onMemoryChange(); });
    }
  }

  async function grade(g: Grade) {
    const card = due[0];
    if (!card) return;
    const res = await fetch(`${API}/review`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student_id: studentId(), card_id: card.id, grade: g }),
    });
    if (res.ok) {
      const j = await res.json();
      setLast(`Next review in ${j.interval} day${j.interval === 1 ? "" : "s"}.`);
    }
    await refresh();
    if (g === "again") onMemoryChange();
  }

  async function wipe() {
    await fetch(`${API}/student?student_id=${studentId()}`, { method: "DELETE" });
    setPack(null); setLast("");
    await refresh(); onMemoryChange();
  }

  const answered = pack ? Object.keys(picked).length : 0;
  const score = pack ? pack.questions.filter((q, i) => picked[i] === q.answer).length : 0;

  return (
    <section aria-label="Study pack" className="space-y-5 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={generate} disabled={!file || loading} aria-busy={loading}
                className="rounded bg-sky-700 px-4 py-2 text-white disabled:opacity-50">
          {loading ? "Working…" : pack ? "Regenerate" : "Generate study pack"}
        </button>
        {/* {weak.length > 0 && (
          <span className="rounded bg-amber-100 px-2 py-1 text-sm text-amber-900">
            Focusing on your weak topics: {weak.join(", ")}
          </span>
        )} */}
      </div>
      {loading && <p role="status">Reading the page and building your pack…</p>}
      {error && <p role="alert" className="text-red-600">{error}</p>}

      {pack && (
        <>
          <h2 className="text-xl font-semibold">{pack.title}</h2>
          {pack.qa.ungrounded_numbers.length > 0 && (
            <p className="rounded border border-amber-500 p-2 text-sm">
              ⚠ Numbers not found in the image text: {pack.qa.ungrounded_numbers.join(", ")}. Check them before studying.
            </p>
          )}

          {pack.notes.length > 0 && (
            <div><h3 className="font-semibold">Notes</h3>
              <ul className="list-disc space-y-1 pl-5">{pack.notes.map((n, i) => <li key={i}><RichText text={n} /></li>)}</ul></div>
          )}

          {pack.flashcards.length > 0 && (
            <div><h3 className="font-semibold">Flashcards <span className="text-sm font-normal text-slate-500">(tap to flip · {pack.deck_added} added to your deck)</span></h3>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {pack.flashcards.map((c, i) => (
                  <button key={i} aria-pressed={!!flipped[i]} onClick={() => setFlipped({ ...flipped, [i]: !flipped[i] })}
                          className="min-h-24 rounded-lg border bg-slate-50 p-3 text-left">
                    <span className="block text-xs uppercase text-slate-500">
                      {flipped[i] ? "Answer" : "Question"}{c.focus ? " · focus topic" : ""}
                    </span>
                    <RichText text={flipped[i] ? c.a : c.q} />
                  </button>
                ))}
              </div></div>
          )}

          {pack.questions.length > 0 && (
            <div><h3 className="font-semibold">Quick quiz</h3>
              <div className="space-y-4" aria-live="polite">
                {pack.questions.map((q, qi) => (
                  <div key={qi} className="space-y-2">
                    <p className="font-medium"><RichText text={q.q} />{q.focus && <span className="ml-2 rounded bg-amber-100 px-1 text-xs">focus</span>}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {q.options.map((o, oi) => {
                        const chosen = picked[qi] !== undefined;
                        const style = !chosen ? "bg-white"
                          : oi === q.answer ? "border-green-600 bg-green-50"
                          : picked[qi] === oi ? "border-red-600 bg-red-50" : "bg-white opacity-60";
                        return (
                          <button key={oi} disabled={chosen} onClick={() => pick(qi, oi)}
                                  className={`rounded border p-2 text-left ${style}`}>
                            <RichText text={o} />
                          </button>
                        );
                      })}
                    </div>
                    {picked[qi] !== undefined && (
                      <p className="text-sm">{picked[qi] === q.answer ? "Correct. " : "Not quite. "}{q.explanation}</p>
                    )}
                  </div>
                ))}
                {answered === pack.questions.length && <p className="font-medium">Score: {score} / {pack.questions.length}</p>}
              </div></div>
          )}

          <p className="text-xs text-slate-500">{pack.provider}{pack.cached ? " (cached)" : ""}</p>
          {/* <TracePanel trace={pack.trace} /> */}
        </>
      )}

      <div className="space-y-2 rounded-lg border border-violet-300 bg-violet-50 p-4">
        <h3 className="font-semibold">Review queue</h3>
        {stats && (
          <p className="text-sm text-slate-600">
            {stats.due} due · {stats.total} cards in your deck{stats.next_due ? ` · next review ${stats.next_due}` : ""}
          </p>
        )}
        {due[0] ? (
          <div className="space-y-2" aria-live="polite">
            <p className="font-medium">{due[0].focus && <span className="mr-2 rounded bg-amber-100 px-1 text-xs">focus</span>}<RichText text={due[0].q} /></p>
            {!reveal ? (
              <button className="rounded border bg-white px-3 py-1" onClick={() => setReveal(true)}>Show answer</button>
            ) : (
              <>
                <p><RichText text={due[0].a} /></p>
                <div className="flex flex-wrap gap-2">
                  {(["again", "hard", "good", "easy"] as Grade[]).map((g) => (
                    <button key={g} onClick={() => grade(g)} className="rounded border bg-white px-3 py-1 capitalize">{g}</button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <p className="text-sm">{stats && stats.total > 0 ? "All caught up. 🎉" : "Generate a study pack to build your deck."}</p>
        )}
        {last && <p className="text-sm text-slate-600">{last}</p>}
      </div>

      <p className="text-xs text-slate-500">
        Stored on this server: your flashcards and topic counts, linked to a random ID kept in this browser.
        Images are never stored. <button className="underline" onClick={wipe}>Delete my data</button>
      </p>
    </section>
  );
}