"use client";
import { useEffect, useRef, useState } from "react";
import { SpringParams, stepSpring } from "@/lib/physics2";
import { arrow } from "@/lib/draw";

const W = 640, H = 380, WALL = 70, FLOOR = 230, NATURAL = 210, PX = 170;      // PX = pixels per metre
const CAPTIONS = ["Fixing the wall and the table…", "Attaching the spring and the mass…",
                  "Marking the rest position and the restoring force…", "Released."];
const TRACE = 4;                                                               // seconds of history in the graph

function draw(ctx: CanvasRenderingContext2D, p: SpringParams, stage: number, x: number, hist: number[]) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#efe9d8"; ctx.fillRect(WALL - 18, FLOOR - 90, 18, 90);                // wall
  ctx.strokeStyle = "#5a5f52"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(WALL, FLOOR - 90); ctx.lineTo(WALL, FLOOR); ctx.lineTo(W - 20, FLOOR); ctx.stroke();
  if (stage < 1) return;

  const bw = Math.min(90, 38 + 14 * Math.sqrt(p.mass_kg)), bh = bw * 0.8;
  const rest = WALL + NATURAL + bw / 2;                                          // block centre at x = 0
  const cx = rest + x * PX, left = cx - bw / 2;

  // zig-zag spring from the wall to the block
  const coils = 12, y0 = FLOOR - bh / 2;
  ctx.strokeStyle = "#526c53"; ctx.lineWidth = 3; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(WALL, y0);
  const lead = Math.min(14, (left - WALL) * 0.15), span = Math.max(4, left - WALL - 2 * lead);
  ctx.lineTo(WALL + lead, y0);
  for (let i = 0; i < coils; i++) ctx.lineTo(WALL + lead + (span * (i + 0.5)) / coils, y0 + (i % 2 ? 16 : -16));
  ctx.lineTo(WALL + lead + span, y0); ctx.lineTo(left, y0); ctx.stroke();

  ctx.fillStyle = "#86a07f"; ctx.strokeStyle = "#425644"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(left, FLOOR - bh, bw, bh, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2f3a31"; ctx.font = "14px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`${p.mass_kg} kg`, cx, FLOOR - bh / 2 + 5); ctx.textAlign = "start";
  if (stage < 2) return;

  ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = "#a09c8c"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(rest, FLOOR - bh - 26); ctx.lineTo(rest, FLOOR + 22); ctx.stroke(); ctx.restore();
  ctx.fillStyle = "#5a5f52"; ctx.font = "13px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("rest (x = 0)", rest, FLOOR + 38); ctx.textAlign = "start";

  const f = -p.spring_k * x, len = Math.max(-110, Math.min(110, f * 0.5));     // restoring force F = -kx
  if (Math.abs(len) > 4) arrow(ctx, cx, FLOOR - bh - 14, cx + len, FLOOR - bh - 14, "#7c3047", "F = −kx");
  ctx.fillStyle = "#2f3a31"; ctx.fillText(`x = ${x.toFixed(2)} m`, WALL + 6, 40);

  // x(t) graph, newest sample on the right
  const gx = 340, gy = 292, gw = 280, gh = 78, amp = Math.max(p.amplitude_m, 0.05);
  ctx.strokeStyle = "#a09c8c"; ctx.lineWidth = 1; ctx.strokeRect(gx, gy, gw, gh);
  ctx.beginPath(); ctx.moveTo(gx, gy + gh / 2); ctx.lineTo(gx + gw, gy + gh / 2); ctx.stroke();
  ctx.fillStyle = "#5a5f52"; ctx.font = "12px sans-serif"; ctx.fillText("position over time", gx + 6, gy + 14);
  if (hist.length > 1) {
    ctx.strokeStyle = "#7c3047"; ctx.lineWidth = 2; ctx.beginPath();
    hist.forEach((v, i) => {
      const px = gx + gw - ((hist.length - 1 - i) / (TRACE * 60)) * gw, py = gy + gh / 2 - (v / amp) * (gh / 2 - 6);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    ctx.stroke();
  }
}

export default function SpringMassSim({ params }: { params: SpringParams }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState(0);
  const [replay, setReplay] = useState(0);
  const sim = useRef({ x: params.amplitude_m, v: 0 });
  const hist = useRef<number[]>([]);
  const pRef = useRef(params); const stRef = useRef(stage);
  pRef.current = params; stRef.current = stage;

  useEffect(() => {
    setStage(0);
    const t = [1, 2, 3].map((i) => setTimeout(() => setStage(i), i * 900));
    return () => t.forEach(clearTimeout);
  }, [replay]);

  useEffect(() => {
    sim.current = { x: params.amplitude_m, v: 0 };
    hist.current = [];
  }, [params.amplitude_m, params.mass_kg, params.spring_k, replay]);

  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const DT = 1 / 480;
    let raf = 0, last = performance.now(), acc = 0, tick = 0;
    const frame = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000); last = now;
      if (stRef.current >= 3) {
        while (acc >= DT) {
          sim.current = stepSpring(pRef.current, sim.current.x, sim.current.v, DT); acc -= DT; tick++;
          if (tick % 8 === 0) { hist.current.push(sim.current.x); if (hist.current.length > TRACE * 60) hist.current.shift(); }
        }
      } else acc = 0;
      draw(ctx, pRef.current, stRef.current, sim.current.x, hist.current);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div>
      <canvas ref={ref} width={W} height={H} role="img"
              aria-label={`A ${params.mass_kg} kilogram mass on a spring of constant ${params.spring_k} newtons per metre, oscillating with amplitude ${params.amplitude_m} metres`}
              className="w-full max-w-[640px] rounded-lg border border-slate-300 bg-white" />
      <div className="mt-2 flex items-center gap-3 text-sm text-slate-600">
        <span>{CAPTIONS[stage]}</span>
        <button className="rounded border px-2 py-0.5" onClick={() => setReplay((r) => r + 1)}>Replay build-up</button>
      </div>
    </div>
  );
}
