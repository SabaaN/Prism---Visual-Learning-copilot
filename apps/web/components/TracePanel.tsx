export type TraceStep = { step?: string; attempt?: number; status: string; detail?: string; error?: string; ms?: number };

const CHIP: Record<string, string> = {
  ok: "bg-green-100 text-green-800", issues: "bg-amber-100 text-amber-800",
  invalid: "bg-amber-100 text-amber-800", failed: "bg-red-100 text-red-800",
  info: "bg-slate-100 text-slate-700",
};

export default function TracePanel({ trace }: { trace: TraceStep[] }) {
  return (
    <details open className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Agent trace</summary>
      <ol className="mt-2 space-y-1">
        {trace.map((t, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-xs ${CHIP[t.status] ?? CHIP.info}`}>{t.status}</span>
            <b>{t.step ?? `attempt ${t.attempt}`}</b>
            {t.detail && <span className="text-slate-600">{t.detail}</span>}
            {t.ms !== undefined && <span className="ml-auto text-xs text-slate-400">{t.ms} ms</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}