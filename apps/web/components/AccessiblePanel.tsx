"use client";
import { useEffect, useState } from "react";
import katex from "katex";
import TracePanel, { TraceStep } from "@/components/TracePanel";
import { speak, pauseSpeech, resumeSpeech, stopSpeech, speechSupported } from "@/lib/speech";

type Result = {
  kind: string;
  layers: { summary: string; detail: string; values: string[] };
  equations: { latex: string; spoken: string }[];
  chart: { type: string; estimated: boolean; facts: string[] } | null;
  speech: { short: string; standard: string; full: string };
  qa: { status: string; verdict: string; unsupported: { claim: string; reason?: string }[]; ungrounded_numbers: string[] };
  trace: TraceStep[]; provider: string; cached: boolean;
};
type Level = "short" | "standard" | "full";
const LEVELS: { id: Level; label: string }[] = [
  { id: "short", label: "Summary only" }, { id: "standard", label: "Summary and detail" }, { id: "full", label: "Everything" },
];

export default function AccessiblePanel({ file, api }: { file: File | null; api: string }) {
  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [level, setLevel] = useState<Level>("full");
  const [rate, setRate] = useState(1);
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [plant, setPlant] = useState(false);
  const [contrast, setContrast] = useState(false);

  useEffect(() => () => stopSpeech(), []);

  async function generate() {
    if (!file) return;
    stopSpeech(); setState("idle"); setLoading(true); setError("");
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch(`${api}/accessible${plant ? "?plant=true" : ""}`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json()).detail ?? res.statusText);
      setData(await res.json());
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }

  function play() { if (data) { setState("playing"); speak(data.speech[level], rate, () => setState("idle")); } }
  function toggle() {
    if (state === "playing") { pauseSpeech(); setState("paused"); }
    else if (state === "paused") { resumeSpeech(); setState("playing"); }
    else play();
  }
  function stop() { stopSpeech(); setState("idle"); }

  const box = contrast ? "bg-black text-yellow-200 border-yellow-300" : "bg-white text-slate-900 border-slate-300";
  const qa = data?.qa;

  return (
    <section aria-label="Accessible version" className={`space-y-4 rounded-lg border p-4 ${box}`}>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={generate} disabled={!file || loading} aria-busy={loading}
                className="rounded bg-sky-700 px-4 py-2 text-white disabled:opacity-50">
          {loading ? "Working…" : data ? "Regenerate" : "Generate accessible version"}
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={contrast} onChange={(e) => setContrast(e.target.checked)} /> High contrast
        </label>
        {/* <label className="flex items-center gap-2 text-xs opacity-70">
          <input type="checkbox" checked={plant} onChange={(e) => setPlant(e.target.checked)} />
          Plant a false sentence (tests the QA agent)
        </label> */}
      </div>
      {loading && <p role="status">Describing, then fact-checking. On the free model this can take up to a minute.</p>}
      {error && <p role="alert" className="text-red-500">{error}</p>}

      {data && (
        <>
          {qa && (
            <div role="status" className={`rounded border p-3 text-sm ${
              qa.verdict === "pass" && qa.ungrounded_numbers.length === 0 ? "border-green-600" : "border-amber-500"}`}>
              {qa.verdict === "pass" && <p>✓ Checked against the image: no unsupported claims found.</p>}
              {qa.verdict === "unchecked" && <p>⚠ The fact-check could not run, so this description is unverified.</p>}
              {qa.verdict === "flag" && (
                <div>
                  <p>⚠ The fact-check flagged {qa.unsupported.length} claim(s) the image does not support:</p>
                  <ul className="list-disc pl-5">{qa.unsupported.map((u, i) => <li key={i}>{u.claim} {u.reason && `(${u.reason})`}</li>)}</ul>
                </div>
              )}
              {qa.ungrounded_numbers.length > 0 && (
                <p>⚠ Numbers not found in the image text: {qa.ungrounded_numbers.join(", ")}.</p>
              )}
            </div>
          )}

          <div role="group" aria-label="Audio" className="flex flex-wrap items-center gap-3">
            {speechSupported() ? (
              <>
                <button onClick={toggle} className="rounded border px-3 py-1">
                  {state === "playing" ? "Pause" : state === "paused" ? "Resume" : "Play audio"}
                </button>
                <button onClick={stop} disabled={state === "idle"} className="rounded border px-3 py-1 disabled:opacity-50">Stop</button>
                <label className="text-sm">Detail
                  <select value={level} onChange={(e) => { stop(); setLevel(e.target.value as Level); }} className="ml-1 rounded border p-1 text-black">
                    {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </select>
                </label>
                <label className="text-sm">Speed {rate.toFixed(1)}×
                  <input type="range" min={0.6} max={1.6} step={0.1} value={rate}
                         onChange={(e) => setRate(Number(e.target.value))} className="ml-1 align-middle" />
                </label>
              </>
            ) : <p className="text-sm">This browser has no speech synthesis. Use a screen reader on the text below.</p>}
          </div>

          <div aria-live="polite" className="space-y-3">
            <div><h3 className="font-semibold">Summary</h3><p>{data.layers.summary}</p></div>
            <div><h3 className="font-semibold">Description</h3><p>{data.layers.detail || "No further detail."}</p></div>
            {data.layers.values.length > 0 && (
              <div><h3 className="font-semibold">Values shown</h3>
                <ul className="list-disc pl-5">{data.layers.values.map((v, i) => <li key={i}>{v}</li>)}</ul></div>
            )}
            {data.equations.length > 0 && (
              <div><h3 className="font-semibold">Equations</h3>
                <ul className="space-y-2">{data.equations.map((e, i) => (
                  <li key={i}>
                    <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: katex.renderToString(e.latex, { throwOnError: false }) }} />
                    <p className="text-sm">Spoken: {e.spoken}</p>
                  </li>))}</ul></div>
            )}
            {data.chart && (
              <div><h3 className="font-semibold">Chart facts (computed, not eyeballed)</h3>
                {data.chart.estimated && <p className="text-sm">Values were read by eye, so treat them as approximate.</p>}
                <ul className="list-disc pl-5">{data.chart.facts.map((f, i) => <li key={i}>{f}</li>)}</ul></div>
            )}
          </div>

          <p className="text-xs opacity-70">{data.provider}{data.cached ? " (cached)" : ""}</p>
          {/* <TracePanel trace={data.trace} /> */}
        </>
      )}
    </section>
  );
}