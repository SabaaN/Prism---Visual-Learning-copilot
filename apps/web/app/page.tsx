"use client";
import { useCallback, useEffect, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import InclineSim from "@/components/InclineSim";
import PendulumSim from "@/components/PendulumSim";
import ProjectileSim from "@/components/ProjectileSim";
import TutorCard from "@/components/TutorCard";
import AccessiblePanel from "@/components/AccessiblePanel";
import StudyPanel from "@/components/StudyPanel";
import TracePanel, { TraceStep } from "@/components/TracePanel";
import { TEMPLATES, Params } from "@/lib/templates";
import { InclineParams, PendulumParams, ProjectileParams } from "@/lib/physics";
import { API, getMemory, postEvent } from "@/lib/api";

type Tab = "simulate" | "accessible" | "study";
type Perception = {
  scene: { diagram_type: string; summary: string; template: string; confidence: number };
  simulation: { template: string; values: Params; missing: string[] } | null;
  route: { primary: Tab; available: Tab[]; reason: string };
  trace: TraceStep[]; provider: string; cached: boolean;
};
type Check = { label: string; unit: string; expected: number; simulated: number; abs_error: number; tolerance: number; passed: boolean };

const LABELS: Record<Tab, string> = { simulate: "Simulate", accessible: "Accessible version", study: "Study pack" };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function Sim({ template, params }: { template: string; params: Params }) {
  if (template === "pendulum") return <PendulumSim params={params as PendulumParams} />;
  if (template === "projectile") return <ProjectileSim params={params as ProjectileParams} />;
  return <InclineSim params={params as InclineParams} />;
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [uploadId, setUploadId] = useState(0);
  const [tab, setTab] = useState<Tab>("simulate");
  const [data, setData] = useState<Perception | null>(null);
  const [params, setParams] = useState<Params | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [bug, setBug] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [weak, setWeak] = useState<string[]>([]);

  const refreshWeak = useCallback(async () => setWeak((await getMemory()).weak), []);
  useEffect(() => { refreshWeak(); }, [refreshWeak]);

  const sim = data?.simulation ?? null;
  const tpl = sim ? TEMPLATES[sim.template] : undefined;
  const missing = sim?.missing ?? [];

  async function onFile(f: File) {
    setFile(f); setUploadId((n) => n + 1);
    setLoading(true); setError(""); setData(null); setConfirmed(false); setCheck(null); setParams(null);
    try {
      const fd = new FormData(); fd.append("file", f);
      const res = await fetch(`${API}/perceive`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json()).detail ?? res.statusText);
      const json: Perception = await res.json();
      setData(json);
      setTab(json.route?.primary ?? "accessible");
      const t = json.simulation ? TEMPLATES[json.simulation.template] : undefined;
      if (json.simulation && t) {
        const p: Params = {};
        t.fields.forEach((fl) => { p[fl.key] = clamp(json.simulation!.values[fl.key], fl.min, fl.max); });
        setParams(p);
      }
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }

  useEffect(() => {
    if (!confirmed || !params || !tpl || !sim) return;
    const timer = setTimeout(async () => {
      const measured = tpl.measure(params);
      if (!isFinite(measured)) return;
      const simulated = bug ? measured * 1.08 : measured;
      try {
        const res = await fetch(`${API}/verify`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ template: sim.template, params, simulated }),
        });
        if (res.ok) setCheck(await res.json());
      } catch { /* backend offline */ }
    }, 250);
    return () => clearTimeout(timer);
  }, [params, confirmed, bug, tpl, sim]);

  const tabs: Tab[] = data?.route?.available ?? ["accessible", "study"];

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <h1 className="text-3xl font-bold">Prism <span className="text-base font-normal text-slate-500">Visual Learning Copilot</span></h1>

      <input type="file" accept="image/*" aria-label="Upload an image"
             onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {loading && <p role="status">Reading and checking your diagram…</p>}
      {error && <p role="alert" className="text-red-600">{error}</p>}

      {data && (
        <section className="space-y-3 rounded-lg border p-4">
          <p><b>{data.scene.diagram_type}</b>: {data.scene.summary}</p>
          <p className="text-sm text-slate-500">
            Model-reported confidence {(data.scene.confidence * 100).toFixed(0)}% · {data.provider}{data.cached ? " (cached)" : ""}
          </p>
          <p className="text-sm">Suggested: <b>{LABELS[data.route.primary]}</b>, because {data.route.reason}.</p>
          <TracePanel trace={data.trace} />
        </section>
      )}

      {data && (
        <div role="tablist" aria-label="Output type" className="flex gap-2 border-b">
          {tabs.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`px-4 py-2 ${tab === t ? "border-b-2 border-sky-600 font-semibold" : "text-slate-500"}`}>
              {LABELS[t]}{data.route.primary === t ? " ★" : ""}
            </button>
          ))}
        </div>
      )}

      {data && tab === "simulate" && tpl && params && !confirmed && (
        <section className="space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">{tpl.title}: confirm the values</h2>
          {missing.length > 0 && (
            <p className="text-sm text-amber-700">
              Missing or implausible in the image: {missing.join(", ")}. Defaults are placeholders, please enter the real values.
            </p>
          )}
          <div className="grid grid-cols-3 gap-3">
            {tpl.fields.map((f) => (
              <label key={f.key} className="text-sm">
                {f.label}
                <input type="number" min={f.min} max={f.max} step={f.step} value={params[f.key]}
                  onChange={(e) => setParams({ ...params, [f.key]: clamp(Number(e.target.value), f.min, f.max) })}
                  className={`mt-1 w-full rounded border p-1 ${missing.includes(f.key) ? "border-amber-500 bg-amber-50" : ""}`} />
              </label>
            ))}
          </div>
          <button className="rounded bg-sky-600 px-4 py-2 text-white" onClick={() => setConfirmed(true)}>
            Confirm and simulate
          </button>
        </section>
      )}

      {data && tab === "simulate" && tpl && sim && params && confirmed && (
        <section className="space-y-4">
          <Sim template={sim.template} params={params} />
          <div className="grid grid-cols-3 gap-3">
            {tpl.fields.map((f) => (
              <label key={f.key} className="text-sm">
                {f.label}: <b>{params[f.key]}</b>
                <input type="range" min={f.min} max={f.max} step={f.step} value={params[f.key]}
                  onChange={(e) => setParams({ ...params, [f.key]: Number(e.target.value) })} className="w-full" />
              </label>
            ))}
          </div>
          <div className="rounded-lg border p-4 text-sm">
            <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tpl.formula, { throwOnError: false }) }} />
            {check && (
              <p className={`mt-2 font-medium ${check.passed ? "text-green-700" : "text-red-700"}`}>
                {check.passed ? "✓ Verified" : "✗ Mismatch"}: simulated {check.label.toLowerCase()} {check.simulated} {check.unit} vs
                SymPy {check.expected} {check.unit} (error {check.abs_error}, tolerance {check.tolerance})
              </p>
            )}
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-500">
              <input type="checkbox" checked={bug} onChange={(e) => setBug(e.target.checked)} />
              Inject a simulation fault (tests that the verifier really catches errors)
            </label>
          </div>
          <TutorCard key={sim.template} tpl={tpl} params={params} weak={weak.includes(sim.template)}
            onOutcome={(ok) => { if (!ok) postEvent(sim.template, "wrong_prediction").then(refreshWeak); }} />
          <button className="text-sm underline" onClick={() => setConfirmed(false)}>Edit values</button>
        </section>
      )}

      {data && (
        <div hidden={tab !== "accessible"}>
          <AccessiblePanel key={`a${uploadId}`} file={file} api={API} />
        </div>
      )}
      {data && (
        <div hidden={tab !== "study"}>
          <StudyPanel key={`s${uploadId}`} file={file} onMemoryChange={refreshWeak} />
        </div>
      )}
    </main>
  );
}