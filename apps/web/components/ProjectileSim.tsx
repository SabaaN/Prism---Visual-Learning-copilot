"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProjectileParams, stepProjectile, measureRange, G } from "@/lib/physics";
import { arrow } from "@/lib/draw";

const W = 640, H = 380, GY = H - 40, X0 = 60;
const CAPTIONS = ["Drawing the ground…", "Placing the launcher…",
                  "Adding the launch velocity and predicted path…", "Launched."];
type Geo = { R: number; scale: number };
type State = { x: number; y: number; vx: number; vy: number; done: boolean; doneAt: number };

const init = (p: ProjectileParams): State => {
  const th = (p.angle_deg * Math.PI) / 180;
  return { x: 0, y: p.height_m, vx: p.speed_mps * Math.cos(th), vy: p.speed_mps * Math.sin(th), done: false, doneAt: 0 };
};

function draw(ctx: CanvasRenderingContext2D, p: ProjectileParams, geo: Geo, stage: number, s: State) {
  const { scale, R } = geo;
  const sx = (x: number) => X0 + x * scale, sy = (y: number) => GY - y * scale;
  const th = (p.angle_deg * Math.PI) / 180;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(10, GY); ctx.lineTo(W - 10, GY); ctx.stroke();
  if (p.height_m > 0) { ctx.fillStyle = "#e2e8f0"; ctx.fillRect(X0 - 40, sy(p.height_m), 40, p.height_m * scale); }
  if (stage < 1) return;

  ctx.fillStyle = "#334155"; ctx.beginPath(); ctx.arc(sx(0), sy(p.height_m), 6, 0, 7); ctx.fill();
  if (stage < 2) return;

  const vy0 = p.speed_mps * Math.sin(th), vx0 = p.speed_mps * Math.cos(th);
  const tf = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * p.height_m)) / G;
  ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = (tf * i) / 60;
    const x = sx(vx0 * t), y = sy(p.height_m + vy0 * t - 0.5 * G * t * t);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke(); ctx.restore();
  const k = 3;   // arrow length per m/s
  arrow(ctx, sx(0), sy(p.height_m), sx(0) + vx0 * k, sy(p.height_m) - vy0 * k, "#9333ea", `v₀ = ${p.speed_mps} m/s`);
  ctx.strokeStyle = "#16a34a"; ctx.beginPath(); ctx.moveTo(sx(R), GY - 8); ctx.lineTo(sx(R), GY + 8); ctx.stroke();
  ctx.fillStyle = "#16a34a"; ctx.font = "14px sans-serif"; ctx.fillText(`R ≈ ${R.toFixed(1)} m`, sx(R) - 30, GY + 24);

  if (stage >= 3) {
    ctx.fillStyle = "#38bdf8"; ctx.strokeStyle = "#0369a1"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), 8, 0, 7); ctx.fill(); ctx.stroke();
  }
}

export default function ProjectileSim({ params }: { params: ProjectileParams }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState(0);
  const [replay, setReplay] = useState(0);
  const sim = useRef<State>(init(params));
  const geo = useMemo<Geo>(() => {
    const vy = params.speed_mps * Math.sin((params.angle_deg * Math.PI) / 180);
    const R = measureRange(params);
    const apex = params.height_m + (vy * vy) / (2 * G);
    return { R, scale: Math.min(40, (W - 110) / Math.max(R, 1), (H - 110) / Math.max(apex, 1)) };
  }, [params.speed_mps, params.angle_deg, params.height_m]);
  const pRef = useRef(params); const gRef = useRef(geo); const stRef = useRef(stage);
  pRef.current = params; gRef.current = geo; stRef.current = stage;

  useEffect(() => {
    setStage(0);
    const t = [1, 2, 3].map((i) => setTimeout(() => setStage(i), i * 900));
    return () => t.forEach(clearTimeout);
  }, [replay]);

  useEffect(() => { sim.current = init(params); },
    [params.speed_mps, params.angle_deg, params.height_m, replay]);

  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const DT = 1 / 240;
    let raf = 0, last = performance.now(), acc = 0;
    const frame = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000); last = now;
      const s = sim.current;
      if (stRef.current >= 3) {
        if (s.done) { if (now - s.doneAt > 1200) sim.current = init(pRef.current); acc = 0; }
        else while (acc >= DT) {
          const r = stepProjectile(s.x, s.y, s.vx, s.vy, DT);
          s.x = r.x; s.y = r.y; s.vy = r.vy; acc -= DT;
          if (s.y <= 0 && s.vy < 0) { s.y = 0; s.done = true; s.doneAt = now; break; }
        }
      } else acc = 0;
      draw(ctx, pRef.current, gRef.current, stRef.current, sim.current);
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