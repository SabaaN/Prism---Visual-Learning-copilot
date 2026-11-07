"use client";
import { useEffect, useState } from "react";
import { Check, ClipboardCheck, X } from "lucide-react";

type Metric = { name: string; detail: string; correct: number; total: number };
type Row = { file: string; expected: string; got: string | null; template_ok: boolean; values_ok: boolean | null; wrong: string[] };
type Results = { generated: string; provider: string; tolerance: number; n: number; metrics: Metric[]; rows: Row[] };

const GREEN = "#2f9a5f";
const pct = (m: Metric) => (m.total ? Math.round((100 * m.correct) / m.total) : 0);
const pretty = (t: string | null) => (t ?? "failed").replace(/_/g, " ");

export default function AccuracyPanel() {
  const [data, setData] = useState<Results | null>(null);
  const [state, setState] = useState<"loading" | "empty" | "ready">("loading");
  const [table, setTable] = useState(false);

  useEffect(() => {
    fetch("/eval-results.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: Results) => { if (j?.n > 0) { setData(j); setState("ready"); } else setState("empty"); })
      .catch(() => setState("empty"));
  }, []);

  const metrics = (data?.metrics ?? []).filter((m) => m.total > 0);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 rounded-3xl border border-slate-200/70 bg-ivory-50/70 p-5 sm:p-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl text-sage-900 sm:text-4xl">How accurate is Prism?</h1>
        <p className="max-w-[62ch] leading-relaxed text-slate-700">
          We do not ask you to take our word for it. Prism is tested on images where a person has already written down the right answer,
          and the score is shown here, including the misses.
        </p>
      </div>

      {state === "loading" && <p className="text-slate-600" role="status">Loading results…</p>}

      {state === "empty" && (
        <div className="flex gap-4 rounded-2xl bg-sage-100/80 p-5 text-sage-900">
          <ClipboardCheck className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
          <p className="leading-relaxed">
            The test has not been run on this deployment yet, so there is no score to show. Run <code className="rounded bg-white/70 px-1.5 py-0.5 text-sm">python eval/run_eval.py</code>{" "}
            in the API folder and redeploy the site.
          </p>
        </div>
      )}

      {data && state === "ready" && (
        <>
          <section className="space-y-4" aria-labelledby="scores">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 id="scores" className="font-display text-2xl text-sage-900">Latest test on {data.n} images</h2>
              <button className="text-sm font-medium text-wine-700 underline" onClick={() => setTable((t) => !t)}>
                {table ? "Show as chart" : "Show as table"}
              </button>
            </div>

            {!table ? (
              <ul className="space-y-5">
                {metrics.map((m) => (
                  <li key={m.name}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-sage-900">{m.name}</span>
                      <span className="tabular-nums text-slate-700"><b className="text-sage-900">{pct(m)}%</b> · {m.correct} of {m.total}</span>
                    </div>
                    <div className="mt-2 h-5 w-full rounded-r-[4px] bg-sage-100" role="img" aria-label={`${m.name}: ${m.correct} of ${m.total}, ${pct(m)} percent`}>
                      <div className="h-5 rounded-r-[4px]" style={{ width: `${pct(m)}%`, background: GREEN }} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{m.detail}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b text-slate-600"><th className="py-2 pr-3 font-medium">Measure</th><th className="py-2 pr-3 text-right font-medium">Correct</th><th className="py-2 text-right font-medium">Of</th></tr></thead>
                <tbody>{metrics.map((m) => (
                  <tr key={m.name} className="border-b"><td className="py-2 pr-3">{m.name}</td><td className="py-2 pr-3 text-right tabular-nums">{m.correct}</td><td className="py-2 text-right tabular-nums">{m.total}</td></tr>
                ))}</tbody>
              </table>
            )}
            <p className="text-sm text-slate-600">
              Read by {data.provider}. A number counts as right when it is within {Math.round(data.tolerance * 100)}% of the one printed on the image.
              Tested {new Date(data.generated).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}.
            </p>
          </section>

          <section className="space-y-3" aria-labelledby="cases">
            <h2 id="cases" className="font-display text-2xl text-sage-900">Every image, including the misses</h2>
            <div className="overflow-x-auto rounded-2xl border bg-white">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead><tr className="border-b bg-sage-50 text-slate-600">
                  <th className="px-4 py-2 font-medium">Image</th><th className="px-4 py-2 font-medium">Should be</th>
                  <th className="px-4 py-2 font-medium">Prism said</th><th className="px-4 py-2 font-medium">Result</th></tr></thead>
                <tbody>{data.rows.map((r) => {
                  const ok = r.template_ok && r.values_ok !== false;
                  return (
                    <tr key={r.file} className="border-b last:border-0">
                      <td className="px-4 py-2">{r.file}</td>
                      <td className="px-4 py-2 capitalize">{pretty(r.expected)}</td>
                      <td className="px-4 py-2 capitalize">{pretty(r.got)}</td>
                      <td className="px-4 py-2">
                        {ok
                          ? <span className="inline-flex items-center gap-1 font-medium text-sage-700"><Check className="h-4 w-4" aria-hidden="true" />Correct</span>
                          : <span className="inline-flex items-center gap-1 font-medium text-wine-700"><X className="h-4 w-4" aria-hidden="true" />
                              {r.template_ok ? `Wrong: ${r.wrong.join(", ").replace(/_/g, " ")}` : "Wrong type"}</span>}
                      </td>
                    </tr>);
                })}</tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <section className="space-y-3" aria-labelledby="limits">
        <h2 id="limits" className="font-display text-2xl text-sage-900">What this does and does not tell you</h2>
        <ul className="list-disc space-y-2 pl-5 leading-relaxed text-slate-700">
          <li>The score measures <b>reading the image</b>. The physics itself is checked separately: every simulation is compared with the textbook equation in SymPy.</li>
          <li>Clean, printed diagrams are easier than blurry or hand-drawn ones. A small test set shows the trend, not a guarantee.</li>
          <li>When a value is missing from an image, Prism asks you for it instead of guessing, and that is scored too.</li>
        </ul>
      </section>
    </div>
  );
}
