"use client";
import { useEffect, useRef, useState } from "react";
import { PendulumParams, stepPendulum, G } from "@/lib/physics";
import { arrow } from "@/lib/draw";

const W = 640, H = 380, PIV = { x: 320, y: 40 };
const CAPTIONS = ["Hanging the pivot…", "Attaching the string and bob…",
                  "Adding forces: weight and tension…", "Released."];

function draw(ctx: CanvasRenderingContext2D, p: PendulumParams, stage: number, th: number) {
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#475569"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(PIV.x - 80, PIV.y); ctx.lineTo(PIV.x + 80, PIV.y); ctx.stroke();
  ctx.fillStyle = "#334155"; ctx.beginPath(); ctx.arc(PIV.x, PIV.y, 5, 0, 7); ctx.fill();
  if (stage < 1) return;

  const px = Math.min(100, 290 / p.length_m), L = p.length_m * px;
  const r = Math.min(28, 10 + 5 * Math.sqrt(p.mass_kg));
  const bx = PIV.x + L * Math.sin(th), by = PIV.y + L * Math.cos(th);
  ctx.strokeStyle = "#64748b"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(PIV.x, PIV.y); ctx.lineTo(bx, by); ctx.stroke();
  ctx.fillStyle = "#38bdf8"; ctx.strokeStyle = "#0369a1"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); ctx.stroke();
  if (stage < 2) return;

  ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(PIV.x, PIV.y); ctx.lineTo(PIV.x, PIV.y + L); ctx.stroke(); ctx.restore();
  const a1 = Math.PI / 2, a2 = Math.PI / 2 - th;
  ctx.strokeStyle = "#334155"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(PIV.x, PIV.y, 55, Math.min(a1, a2), Math.max(a1, a2)); ctx.stroke();
  ctx.fillStyle = "#334155"; ctx.font = "14px sans-serif";
  ctx.fillText(`θ = ${((th * 180) / Math.PI).toFixed(0)}°`, PIV.x + 62, PIV.y + 48);

  const gl = Math.min(90, 30 + 12 * p.mass_kg);
  arrow(ctx, bx, by, bx, by + gl, "#ea580c", "mg");
  arrow(ctx, bx, by, bx - 55 * Math.sin(th), by - 55 * Math.cos(th), "#16a34a", "T");
}

export default function PendulumSim({ params }: { params: PendulumParams }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState(0);
  const [replay, setReplay] = useState(0);
  const sim = useRef({ th: 0, w: 0 });
  const pRef = useRef(params); const stRef = useRef(stage);
  pRef.current = params; stRef.current = stage;

  useEffect(() => {
    setStage(0);
    const t = [1, 2, 3].map((i) => setTimeout(() => setStage(i), i * 900));
    return () => t.forEach(clearTimeout);
  }, [replay]);

  useEffect(() => {
    sim.current = { th: (params.start_angle_deg * Math.PI) / 180, w: 0 };
  }, [params.length_m, params.start_angle_deg, params.mass_kg, replay]);

  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const DT = 1 / 240;
    let raf = 0, last = performance.now(), acc = 0;
    const frame = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000); last = now;
      if (stRef.current >= 3) {
        while (acc >= DT) { sim.current = stepPendulum(pRef.current, sim.current.th, sim.current.w, DT); acc -= DT; }
      } else acc = 0;
      draw(ctx, pRef.current, stRef.current, sim.current.th);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div>
      <canvas ref={ref} width={W} height={H}
              className="w-full max-w-[640px] rounded-lg border border-slate-300 bg-white" />
      <div className="mt-2 flex items-center gap-3 text-sm text-slate-600">
        <span>{CAPTIONS[stage]}</span>
        <button className="rounded border px-2 py-0.5" onClick={() => setReplay((r) => r + 1)}>Replay build-up</button>
      </div>
    </div>
  );
}