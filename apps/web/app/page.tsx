"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import InclineSim from "@/components/InclineSim";
import PendulumSim from "@/components/PendulumSim";
import ProjectileSim from "@/components/ProjectileSim";
import SpringMassSim from "@/components/SpringMassSim";
import AtwoodSim from "@/components/AtwoodSim";
import TutorCard from "@/components/TutorCard";
import AccessiblePanel from "@/components/AccessiblePanel";
import StudyPanel from "@/components/StudyPanel";
import TracePanel, { TraceStep } from "@/components/TracePanel";
import ParticleField from "@/components/ParticleField";
import Shell from "@/components/Shell";
import IntroPanel from "@/components/IntroPanel";
import ChatPanel from "@/components/ChatPanel";
import ProgressPanel from "@/components/ProgressPanel";
import UploadCard from "@/components/UploadCard";
import AccuracyPanel from "@/components/AccuracyPanel";
import { prepareImage } from "@/lib/image";
import { TEMPLATES, Params } from "@/lib/templates";
import { InclineParams, PendulumParams, ProjectileParams } from "@/lib/physics";
import type { AtwoodParams, SpringParams } from "@/lib/physics2";
import { API, getMemory, postEvent } from "@/lib/api";
import type { Tab } from "@/lib/tabs";

type Status = "idle" | "reading" | "ready" | "error";
type Perception = {
  scene: { diagram_type: string; summary: string; template: string; confidence: number };
  simulation: { template: string; values: Params; missing: string[] } | null;
  route: { primary: "simulate" | "accessible" | "study"; available: string[]; reason: string };
  trace: TraceStep[]; provider: string; cached: boolean;
};
type Check = { label: string; unit: string; expected: number; simulated: number; abs_error: number; tolerance: number; passed: boolean };

const ROUTE_TO_TAB: Record<string, Tab> = { simulate: "simulation", accessible: "accessibility", study: "study" };
const HEADINGS: Partial<Record<Tab, { title: string; sub: string }>> = {
  simulation: { title: "Simulation", sub: "Play with the physics in your diagram. Every result is checked against the textbook equation." },
  study: { title: "Study pack", sub: "Turn a board or a page of notes into revision material that adapts to what you find hard." },
  accessibility: { title: "Accessibility", sub: "Hear or read any diagram, chart or equation, described layer by layer and fact-checked against the image." },
};
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 8 * 1024 * 1024;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function validate(f: File): string | null {
  if (!TYPES.includes(f.type)) return "That file type is not supported. Upload a JPEG, PNG or WebP image.";
  if (f.size > MAX_BYTES) return "That image is larger than 8 MB. Resize it and try again.";
  return null;
}

function Sim({ template, params }: { template: string; params: Params }) {
  if (template === "pendulum") return <PendulumSim params={params as PendulumParams} />;
  if (template === "projectile") return <ProjectileSim params={params as ProjectileParams} />;
  if (template === "spring_mass") return <SpringMassSim params={params as SpringParams} />;
  if (template === "atwood") return <AtwoodSim params={params as AtwoodParams} />;
  return <InclineSim params={params as InclineParams} />;
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("intro");
  const [file, setFile] = useState<File | null>(null);
  const [uploadId, setUploadId] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [data, setData] = useState<Perception | null>(null);
  const [suggested, setSuggested] = useState<Tab | null>(null);
  const [params, setParams] = useState<Params | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [bug, setBug] = useState(false);
  const [weak, setWeak] = useState<string[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const refreshWeak = useCallback(async () => setWeak((await getMemory()).weak), []);
  useEffect(() => { refreshWeak(); }, [refreshWeak]);

  const sim = data?.simulation ?? null;
  const tpl = sim ? TEMPLATES[sim.template] : undefined;
  const missing = sim?.missing ?? [];

  async function onFile(raw: File) {
    const problem = validate(raw);
    if (problem) { setError(problem); return; }
    const f = await prepareImage(raw);   // shrink big phone photos before upload

    setFile(f); setUploadId((n) => n + 1);
    setStatus("reading"); setError("");
    setData(null); setSuggested(null); setConfirmed(false); setCheck(null); setParams(null);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch(`${API}/perceive`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json()).detail ?? res.statusText);
      const json: Perception = await res.json();
      setData(json);

      const next = ROUTE_TO_TAB[json.route?.primary] ?? "accessibility";
      setSuggested(next);
      if (tabRef.current === "intro") setTab(next);   // only jump when the student is on the introduction

      const t = json.simulation ? TEMPLATES[json.simulation.template] : undefined;
      if (json.simulation && t) {
        const p: Params = {};
        t.fields.forEach((fl) => { p[fl.key] = clamp(json.simulation!.values[fl.key], fl.min, fl.max); });
        setParams(p);
      }
      setStatus("ready");
    } catch (e: unknown) {
      setError(
        e instanceof TypeError
          ? "Cannot reach the Prism backend. Start it with uvicorn main:app --reload in apps\\api."
          : `${e instanceof Error ? e.message : "Something went wrong."} Study pack and Accessibility do not depend on this step, so you can still use them.`);
      setStatus("error");
      if (tabRef.current === "intro") setTab("accessibility");
    }
  }

  // verification: simulate headlessly here, then SymPy (backend) checks the number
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

  const pick = () => inputRef.current?.click();
  const camera = () => cameraRef.current?.click();
  const heading = HEADINGS[tab];
  const inWorkspace = tab === "simulation" || tab === "study" || tab === "accessibility";

  return (
    <>
      <ParticleField />
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
             aria-label="Upload an image"
             onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1}
             aria-label="Take a photo"
             onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />

      <Shell tab={tab} onTab={setTab} suggested={suggested} weak={weak}>
        {tab === "intro" && (
          <IntroPanel onUpload={pick} onCamera={camera} onExample={onFile} onGo={setTab} reading={status === "reading"} fileName={file?.name ?? null} />
        )}
        {tab === "chat" && <ChatPanel file={file} />}
        {tab === "accuracy" && <AccuracyPanel />}
        {tab === "progress" && (
          <div className="mx-auto w-full max-w-4xl space-y-6 rounded-3xl border border-slate-200/70 bg-ivory-50/70 p-5 sm:p-8">
            <div className="space-y-2">
              <h1 className="font-display text-3xl text-sage-900 sm:text-4xl">Progress</h1>
              <p className="max-w-[60ch] leading-relaxed text-slate-700">See what you have reviewed, what you find hard, and how Prism has adapted to you.</p>
            </div>
            <ProgressPanel onGoStudy={() => setTab("study")} />
          </div>
        )}

        {/* The workspace stays mounted so generated packs and descriptions survive tab changes */}
        <div hidden={!inWorkspace} className="mx-auto w-full max-w-4xl space-y-6 rounded-3xl border border-slate-200/70 bg-ivory-50/70 p-5 sm:p-8">
          {heading && (
            <div className="space-y-2">
              <h1 className="font-display text-3xl text-sage-900 sm:text-4xl">{heading.title}</h1>
              <p className="max-w-[60ch] leading-relaxed text-slate-700">{heading.sub}</p>
            </div>
          )}

          <UploadCard file={file} status={status} error={error} onPick={pick} onDropFile={onFile} onCamera={camera} onExample={onFile} />

          {/* ---------------- Simulation ---------------- */}
          {tab === "simulation" && file && (
            <div className="space-y-6">
              {data && (
                <section className="space-y-3 rounded-2xl border p-5">
                  <h2 className="font-display text-xl text-sage-900">What Prism saw</h2>
                  <p><b className="font-semibold">{data.scene.diagram_type}</b>: {data.scene.summary}</p>
                  <p className="text-sm text-slate-600">
                    Confidence reported by the model: {(data.scene.confidence * 100).toFixed(0)}% · {data.provider}{data.cached ? " (cached)" : ""}
                  </p>
                  {/* <TracePanel trace={data.trace} /> */}
                </section>
              )}

              {status === "error" && (
                <p className="rounded-2xl bg-rose-50 p-5 leading-relaxed text-rose-900">
                  Prism could not read this diagram, so there is nothing to simulate yet. Try a clearer photo, or open the{" "}
                  <button className="font-semibold underline" onClick={() => setTab("study")}>Study pack</button> or{" "}
                  <button className="font-semibold underline" onClick={() => setTab("accessibility")}>Accessibility</button> view.
                </p>
              )}

              {data && !tpl && (
                <p className="rounded-2xl bg-sage-100/80 p-5 leading-relaxed text-sage-900">
                  Prism can&apos;t simulate this type of diagram yet. It works for a block on an incline, a pendulum, a
                  projectile, a spring and mass, and an Atwood machine.{" "}
                  {suggested && suggested !== "simulation" && (
                    <>Try the <button className="font-semibold underline"
                      onClick={() => setTab(suggested)}>{suggested === "study" ? "Study pack" : "Accessibility"}</button> view instead.</>
                  )}
                </p>
              )}

              {tpl && params && !confirmed && (
                <section className="space-y-4 rounded-2xl border p-5">
                  <h2 className="font-display text-xl text-sage-900">{tpl.title}: confirm the values</h2>
                  {missing.length > 0 && (
                    <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      Not clearly shown in the image: {missing.join(", ")}. The highlighted boxes hold placeholder values, so
                      please enter the real ones.
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-3">
                    {tpl.fields.map((f) => (
                      <label key={f.key} className="text-sm font-medium text-slate-700">
                        {f.label}
                        <input type="number" min={f.min} max={f.max} step={f.step} value={params[f.key]}
                          onChange={(e) => setParams({ ...params, [f.key]: clamp(Number(e.target.value), f.min, f.max) })}
                          className={`mt-1 w-full rounded-xl border bg-white px-3 py-2 ${missing.includes(f.key) ? "border-amber-500 bg-amber-50" : ""}`} />
                      </label>
                    ))}
                  </div>
                  <button className="btn-primary" onClick={() => setConfirmed(true)}>Confirm and simulate</button>
                </section>
              )}

              {tpl && sim && params && confirmed && (
                <section className="space-y-5">
                  <Sim template={sim.template} params={params} />
                  <div className="grid gap-4 sm:grid-cols-3">
                    {tpl.fields.map((f) => (
                      <label key={f.key} className="text-sm font-medium text-slate-700">
                        {f.label}: <b>{params[f.key]}</b>
                        <input type="range" min={f.min} max={f.max} step={f.step} value={params[f.key]}
                          onChange={(e) => setParams({ ...params, [f.key]: Number(e.target.value) })} className="mt-1 w-full" />
                      </label>
                    ))}
                  </div>
                  <div className="space-y-2 rounded-2xl border p-5 text-sm">
                    <span dangerouslySetInnerHTML={{ __html: katex.renderToString(tpl.formula, { throwOnError: false }) }} />
                    {check && (
                      <p className={`font-medium ${check.passed ? "text-sage-700" : "text-wine-700"}`} role="status">
                        {check.passed ? "✓ Verified" : "✗ Mismatch"}: simulated {check.label.toLowerCase()} {check.simulated} {check.unit} vs
                        SymPy {check.expected} {check.unit} (error {check.abs_error}, tolerance {check.tolerance})
                      </p>
                    )}
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <input type="checkbox" checked={bug} onChange={(e) => setBug(e.target.checked)} />
                      Inject a simulation fault, to show that the verifier really catches errors
                    </label>
                  </div>
                  <TutorCard key={sim.template} tpl={tpl} params={params} weak={weak.includes(sim.template)}
                    onOutcome={(ok) => { if (!ok) postEvent(sim.template, "wrong_prediction").then(refreshWeak); }} />
                  <button className="text-sm font-medium text-wine-700 underline" onClick={() => setConfirmed(false)}>Edit values</button>
                </section>
              )}
            </div>
          )}

          {/* Study and Accessibility only need the image, not the perception step */}
          {file && (
            <div hidden={tab !== "study"}>
              <StudyPanel key={`s${uploadId}`} file={file} onMemoryChange={refreshWeak} />
            </div>
          )}
          {file && (
            <div hidden={tab !== "accessibility"}>
              <AccessiblePanel key={`a${uploadId}`} file={file} api={API} />
            </div>
          )}
        </div>
      </Shell>
    </>
  );
}
