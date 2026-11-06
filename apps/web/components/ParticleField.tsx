"use client";
import { useEffect, useRef } from "react";

type Particle = {
  x: number; y: number; vx: number; vy: number; r: number;
  glyph?: string; rot: number; vr: number; rose: boolean;
};

const GLYPHS = ["π", "θ", "Σ", "∫", "√", "μ", "Δ", "λ", "∞", "≈"];
const LINK_DISTANCE = 130;
const SAGE = "104,133,102";
const ROSE = "187,113,128";

/**
 * Quiet background: drifting sage dots joined by faint lines, with a few math symbols.
 * Pauses when the tab is hidden, scales with screen area, and stays still for people
 * who prefer reduced motion.
 */
export default function ParticleField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, last = 0, resizeTimer = 0;
    let parts: Particle[] = [];
    const pointer = { x: -9999, y: -9999 };

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.round(Math.min(70, Math.max(22, (w * h) / 20000)));
      const glyphs = Math.min(10, Math.round(count / 6));
      parts = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3 - 0.03,
        r: 1 + Math.random() * 1.6,
        glyph: i < glyphs ? GLYPHS[i % GLYPHS.length] : undefined,
        rot: (Math.random() - 0.5) * 0.6,
        vr: (Math.random() - 0.5) * 0.0015,
        rose: Math.random() < 0.18,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const dots = parts.filter((p) => !p.glyph);

      ctx.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) {
        for (let j = i + 1; j < dots.length; j++) {
          const dx = dots[i].x - dots[j].x, dy = dots[i].y - dots[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 < LINK_DISTANCE * LINK_DISTANCE) {
            const a = (1 - Math.sqrt(d2) / LINK_DISTANCE) * 0.22;
            ctx.strokeStyle = `rgba(${SAGE},${a.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(dots[i].x, dots[i].y);
            ctx.lineTo(dots[j].x, dots[j].y);
            ctx.stroke();
          }
        }
      }

      for (const p of parts) {
        const rgb = p.rose ? ROSE : SAGE;
        if (p.glyph) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.font = `italic ${18 + p.r * 6}px Georgia, "Times New Roman", serif`;
          ctx.fillStyle = `rgba(${rgb},0.3)`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(p.glyph, 0, 0);
          ctx.restore();
        } else {
          ctx.fillStyle = `rgba(${rgb},0.5)`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const step = (dt: number) => {
      const k = dt / 16.67; // normalise to 60 fps
      for (const p of parts) {
        p.x += p.vx * k;
        p.y += p.vy * k;
        p.rot += p.vr * dt;

        const dx = p.x - pointer.x, dy = p.y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < 110 && d > 0.01) {          // soft push away from the pointer
          const push = (1 - d / 110) * 1.1 * k;
          p.x += (dx / d) * push;
          p.y += (dy / d) * push;
        }

        const m = 24;
        if (p.x < -m) p.x = w + m;
        else if (p.x > w + m) p.x = -m;
        if (p.y < -m) p.y = h + m;
        else if (p.y > h + m) p.y = -m;
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(50, now - (last || now));
      last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (reduce || raf) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    const onVisibility = () => (document.hidden ? stop() : start());
    const onMove = (e: PointerEvent) => { pointer.x = e.clientX; pointer.y = e.clientY; };
    const onLeave = () => { pointer.x = pointer.y = -9999; };
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => { build(); draw(); }, 150);
    };

    build();
    draw();
    start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);

    return () => {
      stop();
      window.clearTimeout(resizeTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0" />;
}
