"use client";
import { useEffect, useRef, useState } from "react";
import { InclineParams, stepIncline, inclineAccel, G } from "@/lib/physics";

const W = 640, H = 380, PX_PER_M = 60, BLOCK = 44;
const CAPTIONS = [
  "Drawing the incline…",
  "Placing the block…",
  "Adding forces: weight, normal, friction…",
  "Releasing the block.",
];

const rampLen = (th: number) => Math.min(440, 280 / Math.max(Math.sin(th), 0.01));

function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
               color: string, label: string, dashed = false) {
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.5;
  if (dashed) ctx.setLineDash([6, 4]);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.setLineDash([]);
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath(); ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 10 * Math.cos(a - 0.4), y2 - 10 * Math.sin(a - 0.4));
  ctx.lineTo(x2 - 10 * Math.cos(a + 0.4), y2 - 10 * Math.sin(a + 0.4));
  ctx.closePath(); ctx.fill();
  ctx.font = "14px sans-serif"; ctx.fillText(label, x2 + 6, y2 - 6);
  ctx.restore();
}

function draw(ctx: CanvasRenderingContext2D, p: InclineParams, stage: number, s: number) {
  const th = (p.angle_deg * Math.PI) / 180;
  const R = rampLen(th);
  const A = { x: 70, y: H - 40 };
  const B = { x: A.x + R * Math.cos(th), y: A.y };
  const C = { x: B.x, y: A.y - R * Math.sin(th) };
  ctx.clearRect(0, 0, W, H);

  // ground + incline
  ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(20, A.y); ctx.lineTo(W - 20, A.y); ctx.stroke();
  ctx.fillStyle = "#e2e8f0"; ctx.strokeStyle = "#475569"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#334155"; ctx.font = "15px sans-serif";
  ctx.beginPath(); ctx.arc(A.x, A.y, 45, -th, 0); ctx.stroke();
  ctx.fillText(`${p.angle_deg.toFixed(0)}°`, A.x + 52, A.y - 8);

  if (stage < 1) return;

  // block position along the slope
  const u = R - 50 - s * PX_PER_M;
  const P = { x: A.x + u * Math.cos(th), y: A.y - u * Math.sin(th) };
  ctx.save();
  ctx.translate(P.x, P.y); ctx.rotate(-th);
  ctx.fillStyle = "#38bdf8"; ctx.strokeStyle = "#0369a1"; ctx.lineWidth = 2;
  ctx.fillRect(-BLOCK / 2, -BLOCK, BLOCK, BLOCK); ctx.strokeRect(-BLOCK / 2, -BLOCK, BLOCK, BLOCK);
  ctx.restore();

  if (stage < 2) return;

  // forces (local slope frame -> world coordinates)
  const toW = (lx: number, ly: number) => ({
    x: P.x + lx * Math.cos(th) + ly * Math.sin(th),
    y: P.y - lx * Math.sin(th) + ly * Math.cos(th),
  });
  const Wt = p.mass_kg * G;
  const N = Wt * Math.cos(th);
  const moving = inclineAccel(p, 1) > 0 || s > 0;
  const fr = moving ? p.friction_mu * N : Wt * Math.sin(th);
  const L = (f: number) => Math.min(140, Math.max(14, f * 1.4));
  const c = toW(0, -BLOCK / 2);
  const to = (lx: number, ly: number) => toW(lx, ly - BLOCK / 2);

  let e = to(0, -L(N));               arrow(ctx, c.x, c.y, e.x, e.y, "#16a34a", "N");
  if (fr > 0.01) { e = to(L(fr), 0);  arrow(ctx, c.x, c.y, e.x, e.y, "#dc2626", "f"); }
  e = to(-L(Wt * Math.sin(th)), 0);   arrow(ctx, c.x, c.y, e.x, e.y, "#9333ea", "mg sinθ", true);
  e = to(0, L(Wt * Math.cos(th)));    arrow(ctx, c.x, c.y, e.x, e.y, "#9333ea", "mg cosθ", true);
  arrow(ctx, c.x, c.y, c.x, c.y + L(Wt), "#ea580c", "mg");
}

export default function InclineSim({ params }: { params: InclineParams }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState(0);
  const [replay, setReplay] = useState(0);
  const sim = useRef({ s: 0, v: 0 });
  const pRef = useRef(params);
  const stRef = useRef(stage);
  pRef.current = params; stRef.current = stage;

  useEffect(() => {            // build-up sequence
    setStage(0);
    const t = [1, 2, 3].map((i) => setTimeout(() => setStage(i), i * 900));
    return () => t.forEach(clearTimeout);
  }, [replay]);

  useEffect(() => { sim.current = { s: 0, v: 0 }; },
    [params.angle_deg, params.friction_mu, params.mass_kg]);

  useEffect(() => {            // animation loop, uses the same step function as the verifier
    const ctx = canvasRef.current!.getContext("2d")!;
    const DT = 1 / 240;
    let raf = 0, last = performance.now(), acc = 0;
    const frame = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000); last = now;
      const p = pRef.current;
      if (stRef.current >= 3) {
        while (acc >= DT) {
          const r = stepIncline(p, sim.current.s, sim.current.v, DT);
          sim.current = { s: r.s, v: r.v }; acc -= DT;
        }
        const R = rampLen((p.angle_deg * Math.PI) / 180);
        if (R - 50 - sim.current.s * PX_PER_M <= BLOCK / 2 + 2) sim.current = { s: 0, v: 0 };
      } else acc = 0;
      draw(ctx, p, stRef.current, sim.current.s);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div>
      <canvas ref={canvasRef} width={W} height={H}
              className="w-full max-w-[640px] rounded-lg border border-slate-300 bg-white" />
      <div className="mt-2 flex items-center gap-3 text-sm text-slate-600">
        <span>{CAPTIONS[stage]}</span>
        <button className="rounded border px-2 py-0.5" onClick={() => setReplay((r) => r + 1)}>
          Replay build-up
        </button>
      </div>
    </div>
  );
}