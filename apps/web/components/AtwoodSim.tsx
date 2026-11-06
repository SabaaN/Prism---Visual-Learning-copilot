"use client";
import { useEffect, useRef, useState } from "react";
import { AtwoodParams, AtwoodState, atwoodStart, atwoodTension, stepAtwood } from "@/lib/physics2";
import { arrow } from "@/lib/draw";

const W = 640, H = 420, CX = 320, PY = 62, PR = 28, TOP = 130, LIMIT = 70;     // LIMIT: how far a mass may travel (px)
const CAPTIONS = ["Hanging the pulley…", "Threading the string and hanging the masses…",
                  "Adding forces: weight and tension…", "Released. The masses restart when one reaches its limit."];
const PX = 22;                                                                  // pixels per metre of travel

function box(ctx: CanvasRenderingContext2D, cx: number, top: number, m: number, name: string) {
  const w = Math.min(84, 34 + 12 * Math.sqrt(m)), h = w * 0.85;
  ctx.fillStyle = "#86a07f"; ctx.strokeStyle = "#425644"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(cx - w / 2, top, w, h, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2f3a31"; ctx.font = "13px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(name, cx, top + h / 2 - 2); ctx.fillText(`${m} kg`, cx, top + h / 2 + 15); ctx.textAlign = "start";
  return h;
}

function draw(ctx: CanvasRenderingContext2D, p: AtwoodParams, stage: number, s: AtwoodState) {
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#5a5f52"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(CX - 70, 20); ctx.lineTo(CX + 70, 20); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(CX, 20); ctx.lineTo(CX, PY); ctx.stroke();
  ctx.fillStyle = "#efe9d8"; ctx.strokeStyle = "#5a5f52"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(CX, PY, PR, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2f3a31"; ctx.beginPath(); ctx.arc(CX, PY, 4, 0, 7); ctx.fill();
  if (stage < 1) return;

  const lx = CX - PR, rx = CX + PR;
  const d1 = Math.max(-LIMIT, Math.min(LIMIT, s.x1 * PX)), d2 = Math.max(-LIMIT, Math.min(LIMIT, s.x2 * PX));
  const t1 = TOP + LIMIT + d1, t2 = TOP + LIMIT + d2;                            // top edges of the two masses
  ctx.strokeStyle = "#7a7a6c"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(lx, t1); ctx.lineTo(lx, PY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(rx, t2); ctx.lineTo(rx, PY); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, PY, PR, Math.PI, 0); ctx.stroke();
  const h1 = box(ctx, lx, t1, p.m1_kg, "m₁"), h2 = box(ctx, rx, t2, p.m2_kg, "m₂");
  if (stage < 2) return;

  const T = atwoodTension(p, s), g = 9.81;
  const scale = 44 / Math.max(p.m1_kg, p.m2_kg, 1e-6) / g;                      // longest weight arrow: 44 px
  const w1 = Math.max(18, p.m1_kg * g * scale), w2 = Math.max(18, p.m2_kg * g * scale);
  const tl = Math.max(14, T * scale);
  arrow(ctx, lx, t1 + h1, lx, t1 + h1 + w1, "#344537", "m₁g");
  arrow(ctx, rx, t2 + h2, rx, t2 + h2 + w2, "#344537", "m₂g");
  arrow(ctx, lx - 22, t1 + 4, lx - 22, t1 + 4 - tl, "#526c53", "T");
  arrow(ctx, rx + 22, t2 + 4, rx + 22, t2 + 4 - tl, "#526c53", "T");
}

export default function AtwoodSim({ params }: { params: AtwoodParams }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState(0);
  const [replay, setReplay] = useState(0);
  const sim = useRef<AtwoodState>(atwoodStart());
  const pRef = useRef(params); const stRef = useRef(stage);
  pRef.current = params; stRef.current = stage;

  useEffect(() => {
    setStage(0);
    const t = [1, 2, 3].map((i) => setTimeout(() => setStage(i), i * 900));
    return () => t.forEach(clearTimeout);
  }, [replay]);

  useEffect(() => { sim.current = atwoodStart(); }, [params.m1_kg, params.m2_kg, replay]);

  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const DT = 1e-4;                                  // the stiff string needs small steps
    let raf = 0, last = performance.now(), acc = 0;
    const frame = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000); last = now;
      if (stRef.current >= 3) {
        while (acc >= DT) { sim.current = stepAtwood(pRef.current, sim.current, DT); acc -= DT; }
        if (Math.max(Math.abs(sim.current.x1), Math.abs(sim.current.x2)) * PX > LIMIT) sim.current = atwoodStart();
      } else acc = 0;
      draw(ctx, pRef.current, stRef.current, sim.current);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div>
      <canvas ref={ref} width={W} height={H} role="img"
              aria-label={`An Atwood machine: a ${params.m1_kg} kilogram mass and a ${params.m2_kg} kilogram mass hanging over a pulley`}
              className="w-full max-w-[640px] rounded-lg border border-slate-300 bg-white" />
      <div className="mt-2 flex items-center gap-3 text-sm text-slate-600">
        <span>{CAPTIONS[stage]}</span>
        <button className="rounded border px-2 py-0.5" onClick={() => setReplay((r) => r + 1)}>Replay build-up</button>
      </div>
    </div>
  );
}
