"use client";
import { useState } from "react";
import { Template, Params } from "@/lib/templates";

const OPTIONS = [{ id: "up", label: "Increases" }, { id: "same", label: "Stays the same" }, { id: "down", label: "Decreases" }];

function outcome(tpl: Template, params: Params) {
  const { param, also = [], factor } = tpl.predict;
  const before = tpl.measure(params);
  const changed = { ...params };
  for (const k of [param, ...also]) changed[k] = params[k] * factor;       // some predictions change several values at once
  const after = tpl.measure(changed);
  const rel = Math.abs(before) < 1e-6 && Math.abs(after) < 1e-6 ? 0 : (after - before) / Math.max(Math.abs(before), 1e-9);
  const truth = Math.abs(rel) < 0.01 ? "same" : rel > 0 ? "up" : "down";
  return { before, after, truth };
}

export default function TutorCard({ tpl, params, weak = false, onOutcome }: {
  tpl: Template; params: Params; weak?: boolean; onOutcome?: (correct: boolean) => void;
}) {
  const [guess, setGuess] = useState<string | null>(null);
  const { param, factor, question, why } = tpl.predict;
  const field = tpl.fields.find((f) => f.key === param)!;
  const name = tpl.predict.label ?? field.label;
  const res = guess ? outcome(tpl, params) : null;

  function choose(id: string) {
    setGuess(id);
    onOutcome?.(id === outcome(tpl, params).truth);
  }

  return (
    <section className="space-y-2 rounded-lg border border-violet-300 bg-violet-50 p-4 text-sm">
      <h3 className="font-semibold">Predict, then test</h3>
      {weak && !guess && (
        <p className="rounded bg-amber-100 p-2 text-amber-900">
          You&apos;ve missed a prediction like this before. Hint: check whether &quot;{name}&quot; appears anywhere in the formula above.
        </p>
      )}
      <p>{question}</p>
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <button key={o.id} disabled={!!guess} onClick={() => choose(o.id)}
            className={`rounded border px-3 py-1 ${guess === o.id ? "bg-violet-600 text-white" : "bg-white"}`}>
            {o.label}
          </button>
        ))}
      </div>
      {guess && res && (
        <div className="space-y-1">
          <p className={guess === res.truth ? "font-medium text-green-700" : "font-medium text-red-700"}>
            {guess === res.truth ? "Correct." : "Not quite."} {tpl.metric[0].toUpperCase() + tpl.metric.slice(1)} goes from{" "}
            {res.before.toFixed(2)} to {res.after.toFixed(2)} {tpl.unit} when {name} × {factor}.
          </p>
          <p>{why}</p>
          <p className="text-slate-600">Now try it with the sliders and watch it happen.</p>
          <button className="underline" onClick={() => setGuess(null)}>Try another guess</button>
        </div>
      )}
    </section>
  );
}
