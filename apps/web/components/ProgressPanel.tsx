"use client";
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, Sprout } from "lucide-react";
import { API, studentId } from "@/lib/api";

type Day = { day: string; reviewed: number; missed: number };
type Topic = { topic: string; cards: number; due: number; struggles: number; weak: boolean };
type Progress = {
  deck: { total: number; due_now: number; due_next_7: number; new: number; learning: number; mature: number };
  week: Day[];
  week_total: number;
  recall_rate: number | null;
  streak: number;
  total_reviews: number;
  topics: Topic[];
  struggles: { quiz_miss: number; recall_fail: number; wrong_prediction: number };
  weak: string[];
  focus_due: number;
  empty: boolean;
};

// Chart colours were checked with the dataviz validator against the ivory surface:
// one series -> one colour; the deck stages are a one-hue light-to-dark ramp.
const COLUMN = "#2f9a5f";
const STAGES = [
  { key: "new", name: "New", note: "not reviewed yet", fill: "#84ba94", ink: "#14201a" },
  { key: "learning", name: "Learning", note: "next review within three weeks", fill: "#3f9a64", ink: "#14201a" },
  { key: "mature", name: "Mature", note: "next review three weeks or more away", fill: "#1f6e45", ink: "#ffffff" },
] as const;
const TEMPLATE_NAMES: Record<string, string> = {
  block_on_incline: "block on an incline", pendulum: "pendulum", projectile: "projectile",
};

const pretty = (t: string) => { const s = t.replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };
const dayDate = (iso: string) => new Date(`${iso}T00:00:00`);
const weekday = (iso: string) => dayDate(iso).toLocaleDateString(undefined, { weekday: "short" });
const longDay = (iso: string) => dayDate(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Figure({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="p-5">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="mt-1">
        <span className="block text-4xl font-semibold text-sage-900">{value}</span>
        <span className="mt-1 block text-sm text-slate-600">{sub}</span>
      </dd>
    </div>
  );
}

function WeekChart({ week }: { week: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const peak = Math.max(...week.map((w) => w.reviewed));
  const top = Math.max(4, Math.ceil(peak / 4) * 4);                 // clean tick values: 0, top/2, top
  const ticks = [0, top / 2, top];
  const total = week.reduce((a, w) => a + w.reviewed, 0);
  const tip = hover === null ? null : week[hover];

  return (
    <section aria-labelledby="week-title" className="space-y-3 rounded-2xl border p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="week-title" className="font-display text-xl text-sage-900">Cards reviewed each day</h2>
          <p className="text-sm text-slate-600">Last seven days · {plural(total, "review")}</p>
        </div>
        <button className="text-sm font-medium text-wine-700 underline" onClick={() => setTable((t) => !t)}>
          {table ? "View as chart" : "View as table"}
        </button>
      </div>

      {table ? (
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b text-slate-600"><th className="py-2 font-medium">Day</th><th className="py-2 font-medium">Reviewed</th><th className="py-2 font-medium">Forgotten</th></tr></thead>
          <tbody>
            {week.map((w) => (
              <tr key={w.day} className="border-b last:border-0">
                <td className="py-2">{longDay(w.day)}</td><td className="py-2 tabular-nums">{w.reviewed}</td><td className="py-2 tabular-nums">{w.missed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div role="group" aria-label="Cards reviewed each day, last seven days" className="pb-1">
          <div className="relative pl-8 pt-9">
            <div className="relative h-40">
              {ticks.map((t) => (
                <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-slate-300" : "border-slate-200"}`}
                     style={{ bottom: `${(t / top) * 100}%` }}>
                  <span className="absolute -left-8 w-6 -translate-y-1/2 text-right text-[11px] tabular-nums text-slate-500">{t}</span>
                </div>
              ))}

              <div className="absolute inset-0 flex">
                {week.map((w, i) => (
                  <div key={w.day} role="img" tabIndex={0}
                       aria-label={`${longDay(w.day)}: ${plural(w.reviewed, "card")} reviewed, ${w.missed} forgotten`}
                       onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                       onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                       className={`flex min-w-6 flex-1 items-end justify-center rounded-md ${hover === i ? "bg-sage-100/80" : ""}`}>
                    {w.reviewed > 0 && (
                      <span className="relative block w-full max-w-6 rounded-t-[4px]"
                            style={{ height: `${(w.reviewed / top) * 100}%`, background: COLUMN }}>
                        {w.reviewed === peak && (
                          <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs font-semibold text-slate-700">{w.reviewed}</span>
                        )}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {tip && hover !== null && (
                <div aria-hidden="true"
                     className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border bg-ivory-50 px-3 py-2 text-xs shadow-sm"
                     style={{ left: `clamp(64px, ${((hover + 0.5) / 7) * 100}%, calc(100% - 64px))`, top: -52 }}>
                  <span className="block font-semibold text-sage-900">{longDay(tip.day)}</span>
                  <span className="block text-slate-700">{plural(tip.reviewed, "card")} reviewed · {tip.missed} forgotten</span>
                </div>
              )}
            </div>

            <div className="mt-2 flex">
              {week.map((w, i) => (
                <span key={w.day} className={`min-w-6 flex-1 text-center text-xs ${i === 6 ? "font-semibold text-sage-900" : "text-slate-600"}`}>
                  {i === 6 ? "Today" : weekday(w.day)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      {total === 0 && !table && <p className="text-sm text-slate-600">No reviews yet this week. Reviewing a flashcard adds to this chart.</p>}
    </section>
  );
}

function DeckBar({ deck }: { deck: Progress["deck"] }) {
  if (deck.total === 0) return null;
  const parts = STAGES.map((s) => ({ ...s, n: deck[s.key] })).filter((p) => p.n > 0);
  const label = STAGES.map((s) => `${s.name}: ${plural(deck[s.key], "card")}`).join(", ");

  return (
    <section aria-labelledby="deck-title" className="space-y-3 rounded-2xl border p-5">
      <div>
        <h2 id="deck-title" className="font-display text-xl text-sage-900">Your deck</h2>
        <p className="text-sm text-slate-600">{plural(deck.total, "flashcard")}, by how well you know them</p>
      </div>
      <div role="img" aria-label={label} className="flex h-7 gap-0.5">
        {parts.map((p) => {
          const share = Math.round((p.n / deck.total) * 100);
          return (
            <div key={p.key} title={`${p.name}: ${plural(p.n, "card")} (${share}%)`}
                 className="flex min-w-0 items-center rounded px-2 text-xs font-semibold"
                 style={{ flexGrow: p.n, flexBasis: 0, background: p.fill, color: p.ink }}>
              {share >= 14 ? `${share}%` : null}
            </div>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-700">
        {STAGES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: s.fill }} />
            <span><b className="font-semibold">{s.name}</b> <span className="text-slate-600">{s.note}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ProgressPanel({ onGoStudy }: { onGoStudy: () => void }) {
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch(`${API}/progress?student_id=${studentId()}`);
      if (!res.ok) throw new Error(res.statusText);
      setData(await res.json());
    } catch {
      setError("Could not load your progress. Check that the Prism backend is running, then try again.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading && !data) {
    return <p role="status" className="flex items-center gap-2 text-slate-600"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading your progress…</p>;
  }
  if (error) {
    return (
      <div role="alert" className="space-y-3 rounded-2xl bg-rose-50 p-5 text-rose-900">
        <p>{error}</p>
        <button className="btn-quiet" onClick={load}>Try again</button>
      </div>
    );
  }
  if (!data) return null;

  if (data.empty) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed border-sage-300 bg-sage-50/70 px-6 py-12 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-sage-200 text-sage-800"><Sprout className="h-7 w-7" aria-hidden="true" /></span>
        <h2 className="font-display text-xl text-sage-900">Nothing to show yet</h2>
        <p className="max-w-[48ch] leading-relaxed text-slate-700">
          Make a study pack and review a flashcard, or answer a prediction in a simulation. Your progress builds from there.
        </p>
        <button className="btn-primary" onClick={onGoStudy}>Make a study pack</button>
      </div>
    );
  }

  const { deck, weak } = data;
  const adapted: string[] = [];
  if (data.focus_due > 0)
    adapted.push(`${plural(data.focus_due, "due card")} sit${data.focus_due === 1 ? "s" : ""} on a weak topic (${weak.map(pretty).join(", ")}), so they come first in your review queue.`);
  if (weak.length > 0)
    adapted.push(`New study packs ask about ${weak.map(pretty).join(", ")} first and mark those cards as focus topics.`);
  const hinted = weak.filter((w) => TEMPLATE_NAMES[w]).map((w) => TEMPLATE_NAMES[w]);
  if (hinted.length > 0)
    adapted.push(`The simulation tutor adds a hint on your ${hinted.join(" and ")} predictions, because you missed it before.`);

  const slips: [string, number][] = [
    ["Quiz answers missed", data.struggles.quiz_miss],
    ["Flashcards forgotten", data.struggles.recall_fail],
    ["Simulation predictions missed", data.struggles.wrong_prediction],
  ];

  return (
    <div className="space-y-6">
      <dl className="grid divide-y rounded-2xl border bg-ivory-50/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Figure label="Due now" value={String(deck.due_now)}
                sub={deck.due_next_7 > 0 ? `${deck.due_next_7} more in the next 7 days` : "Nothing else due this week"} />
        <Figure label="Day streak" value={String(data.streak)}
                sub={data.streak > 0 ? "days in a row with a review" : "Review a card to start one"} />
        <Figure label="Recalled this week" value={data.recall_rate === null ? "–" : `${data.recall_rate}%`}
                sub={data.recall_rate === null ? "No reviews yet" : `of ${plural(data.week_total, "review")}`} />
      </dl>

      {deck.due_now > 0 && (
        <button className="btn-primary" onClick={onGoStudy}>Review {plural(deck.due_now, "card")}</button>
      )}

      <WeekChart week={data.week} />
      <DeckBar deck={deck} />

      <section aria-labelledby="topics-title" className="space-y-3 rounded-2xl border p-5">
        <div>
          <h2 id="topics-title" className="font-display text-xl text-sage-900">Topics</h2>
          <p className="text-sm text-slate-600">The ones you find hardest are listed first</p>
        </div>
        {data.topics.length > 0 ? (
          <ul className="divide-y">
            {data.topics.map((t) => (
              <li key={t.topic} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <span className="basis-full font-medium text-sage-900 sm:min-w-0 sm:flex-1 sm:basis-0">
                  {pretty(t.topic)}
                  {t.weak && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-800">Focus</span>}
                </span>
                <span className="text-sm text-slate-600">
                  {t.cards > 0 ? `${plural(t.cards, "card")}${t.due > 0 ? `, ${t.due} due` : ""}` : "No flashcards"}
                  {t.struggles > 0 ? ` · missed ${plural(t.struggles, "time")}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-600">Topics appear here once you have flashcards or miss something.</p>}

        {slips.some(([, n]) => n > 0) && (
          <dl className="grid gap-x-8 gap-y-1 border-t pt-3 text-sm sm:grid-cols-3">
            {slips.map(([label, n]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
                <dt className="text-slate-600">{label}</dt>
                <dd className="font-semibold text-sage-900">{n}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section aria-labelledby="adapt-title" className="space-y-3 rounded-2xl bg-sage-100/80 p-5">
        <h2 id="adapt-title" className="font-display text-xl text-sage-900">What Prism has adapted for you</h2>
        {adapted.length > 0 ? (
          <ul className="list-disc space-y-1.5 pl-5 leading-relaxed text-sage-900">
            {adapted.map((a) => <li key={a}>{a}</li>)}
          </ul>
        ) : (
          <p className="leading-relaxed text-sage-900">
            Nothing yet. When you miss a quiz answer, forget a flashcard or get a simulation prediction wrong, Prism starts putting those topics first.
          </p>
        )}
      </section>

      <p className="text-xs leading-relaxed text-slate-600">
        Your progress is stored on this server under a random ID kept in this browser. Images are never stored. You can delete it all from the Study pack tab.
      </p>
    </div>
  );
}
