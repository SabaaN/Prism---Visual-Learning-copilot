"use client";
import { useEffect, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import InclineSim from "@/components/InclineSim";
import { InclineParams, measureAcceleration } from "@/lib/physics";

const API = "http://localhost:8000";

type Perception = {
  scene: { diagram_type: string; summary: string; template: string; confidence: number;
           uncertain_fields: string[]; labels: string[] };
  simulation: { values: InclineParams; missing: string[] } | null;
  trace: { attempt: number; status: string; error?: string }[];
  provider: string; cached: boolean;
};
type Check = { expected_a: number; simulated_a: number; abs_error: number; tolerance: number; passed: boolean };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const FIELDS: { key: keyof InclineParams; label: string; min: number; max: number; step: number }[] = [
  { key: "mass_kg", label: "Mass (kg)", min: 0.5, max: 20, step: 0.5 },
  { key: "angle_deg", label: "Angle (°)", min: 1, max: 75, step: 1 },
  { key: "friction_mu", label: "Friction μ", min: 0, max: 1.5, step: 0.05 },
];

export default function Home() {
  const [data, setData] = useState<Perception | null>(null);
  const [params, setParams] = useState<InclineParams | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onFile(f: File) {
    setLoading(true); setError(""); setData(null); setConfirmed(false); setCheck(null);
    try {
      const fd = new FormData(); fd.append("file", f);
      const res = await fetch(`${API}/perceive`, { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json()).detail ?? res.statusText);
      const json: Perception = await res.json();
      setData(json);
      if (json.simulation) {
        const v = json.simulation.values;
        setParams({ mass_kg: clamp(v.mass_kg, 0.5, 20), angle_deg: clamp(v.angle_deg, 1, 75),
                    friction_mu: clamp(v.friction_mu, 0, 1.5) });
      }
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }

  // numeric verification: simulate headlessly in the browser, ask the backend (SymPy) to check it
  useEffect(() => {
    if (!confirmed || !params) return;
    const t = setTimeout(async () => {
      const simulated_a = measureAcceleration(params);
      try {
        const res = await fetch(`${API}/verify/incline`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ angle_deg: params.angle_deg, friction_mu: params.friction_mu, simulated_a }),
        });
        if (res.ok) setCheck(await res.json());
      } catch { /* backend offline */ }
    }, 250);
    return () => clearTimeout(t);
  }, [params, confirmed]);

  const missing = data?.simulation?.missing ?? [];
  const formula = katex.renderToString("a = g(\\sin\\theta - \\mu\\cos\\theta)", { throwOnError: false });

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <h1 className="text-3xl font-bold">Prism <span className="text-base font-normal text-slate-500">Visual Learning Copilot</span></h1>

      <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {loading && <p>Reading your diagram…</p>}
      {error && <p className="text-red-600">{error}</p>}

      {data && (
        <section className="space-y-2 rounded-lg border p-4">
          <p><b>{data.scene.diagram_type}</b>: {data.scene.summary}</p>
          <p className="text-sm text-slate-500">
            Model confidence {(data.scene.confidence * 100).toFixed(0)}% · {data.provider}{data.cached ? " (cached)" : ""}
          </p>
          <details className="text-sm"><summary>Agent trace</summary>
            <ul>{data.trace.map((t) => <li key={t.attempt}>Attempt {t.attempt}: {t.status} {t.error ?? ""}</li>)}</ul>
          </details>
        </section>
      )}

      {data && !data.simulation && (
        <p className="rounded-lg bg-amber-50 p-4">
          I can describe this diagram, but I can&apos;t simulate this type yet.
          (Accessible and study-pack versions are coming.)
        </p>
      )}

      {data?.simulation && params && !confirmed && (
        <section className="space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">Confirm the values</h2>
          {missing.length > 0 && (
            <p className="text-sm text-amber-700">
              Not found in the image: {missing.join(", ")}. Please enter them (defaults are placeholders).
            </p>
          )}
          <div className="grid grid-cols-3 gap-3">
            {FIELDS.map((f) => (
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

      {data?.simulation && params && confirmed && (
        <section className="space-y-4">
          <InclineSim params={params} />
          <div className="grid grid-cols-3 gap-3">
            {FIELDS.map((f) => (
              <label key={f.key} className="text-sm">
                {f.label}: <b>{params[f.key]}</b>
                <input type="range" min={f.min} max={f.max} step={f.step} value={params[f.key]}
                  onChange={(e) => setParams({ ...params, [f.key]: Number(e.target.value) })} className="w-full" />
              </label>
            ))}
          </div>
          <div className="rounded-lg border p-4 text-sm">
            <span dangerouslySetInnerHTML={{ __html: formula }} />
            {check && (
              <p className={`mt-2 font-medium ${check.passed ? "text-green-700" : "text-red-700"}`}>
                {check.passed ? "✓ Verified" : "✗ Mismatch"}: simulated {check.simulated_a} m/s² vs
                SymPy {check.expected_a} m/s² (error {check.abs_error}, tolerance {check.tolerance})
              </p>
            )}
          </div>
          <button className="text-sm underline" onClick={() => setConfirmed(false)}>Edit values</button>
        </section>
      )}
    </main>
  );
}