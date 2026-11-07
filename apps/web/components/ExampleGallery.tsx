"use client";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";

export const EXAMPLES = [
  { id: "incline", title: "Block on an incline", note: "Simulate" },
  { id: "pendulum", title: "Simple pendulum", note: "Simulate" },
  { id: "projectile", title: "Projectile motion", note: "Simulate" },
  { id: "spring", title: "Mass on a spring", note: "Simulate" },
  { id: "atwood", title: "Atwood machine", note: "Simulate" },
  { id: "chart", title: "Study chart", note: "Describe and revise" },
];

export default function ExampleGallery({ onExample, disabled, compact = false }: {
  onExample: (f: File) => void; disabled?: boolean; compact?: boolean;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [err, setErr] = useState("");

  async function pick(id: string, title: string) {
    setErr(""); setLoading(id);
    try {
      const r = await fetch(`/examples/${id}.png`);
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      onExample(new File([blob], `example-${id}.png`, { type: "image/png" }));
    } catch {
      setErr(`Could not load the ${title.toLowerCase()} example. Check your connection and try again.`);
    } finally { setLoading(null); }
  }

  return (
    <div className="space-y-3">
      <ul className={`grid gap-3 ${compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-3"}`}>
        {EXAMPLES.map((ex) => (
          <li key={ex.id}>
            <button type="button" disabled={disabled || loading !== null} onClick={() => pick(ex.id, ex.title)}
                    className="group relative block w-full overflow-hidden rounded-2xl border bg-white text-left transition-colors hover:border-sage-500 disabled:opacity-60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/examples/${ex.id}.png`} alt="" loading="lazy" className="aspect-[900/560] w-full object-cover" />
              <span className="block border-t px-3 py-2">
                <span className="block text-sm font-semibold text-sage-900">{ex.title}</span>
                <span className="block text-xs text-slate-600">{ex.note}</span>
              </span>
              {loading === ex.id && (
                <span className="absolute inset-0 grid place-items-center bg-white/70">
                  <LoaderCircle className="h-6 w-6 animate-spin text-sage-700" aria-label="Loading example" />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {err && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">{err}</p>}
    </div>
  );
}
