export const G = 9.81;
export type InclineParams = { mass_kg: number; angle_deg: number; friction_mu: number };

export function inclineAccel(p: InclineParams, v: number): number {
  const th = (p.angle_deg * Math.PI) / 180;
  const drive = G * Math.sin(th);
  const fric = p.friction_mu * G * Math.cos(th);
  if (v <= 0 && drive <= fric) return 0;   // static: friction holds the block
  return drive - fric;
}

// one semi-implicit Euler step; s = distance travelled down the slope (m)
export function stepIncline(p: InclineParams, s: number, v: number, dt: number) {
  const a = inclineAccel(p, v);
  const v2 = v + a * dt;
  return { s: s + v2 * dt, v: v2, a };
}

// headless run, then a = 2s/T² from the distance covered (independent of the closed form)
export function measureAcceleration(p: InclineParams, T = 1, dt = 1 / 240): number {
  let s = 0, v = 0;
  const n = Math.round(T / dt);
  for (let i = 0; i < n; i++) { const r = stepIncline(p, s, v, dt); s = r.s; v = r.v; }
  return (2 * s) / (T * T);
}

export type Params = Record<string, number>;
const rad = (d: number) => (d * Math.PI) / 180;

// ---------- pendulum (full nonlinear equation, no small-angle shortcut) ----------
export type PendulumParams = { mass_kg: number; length_m: number; start_angle_deg: number };

export function stepPendulum(p: PendulumParams, th: number, w: number, dt: number) {
  const w2 = w + (-(G / p.length_m) * Math.sin(th)) * dt;
  return { th: th + w2 * dt, w: w2 };
}

// time for the first swing through the bottom (θ = 0), times 4 = period
export function measurePeriod(p: PendulumParams, dt = 0.001): number {
  let th = rad(p.start_angle_deg), w = 0, t = 0;
  while (t < 120) {
    const prev = th;
    const r = stepPendulum(p, th, w, dt);
    th = r.th; w = r.w; t += dt;
    if (th <= 0) return 4 * (t - dt + (prev / (prev - th)) * dt);
  }
  return NaN;
}

// ---------- projectile ----------
export type ProjectileParams = { speed_mps: number; angle_deg: number; height_m: number };

export function stepProjectile(x: number, y: number, vx: number, vy: number, dt: number) {
  const vy2 = vy - G * dt;
  return { x: x + vx * dt, y: y + vy2 * dt, vx, vy: vy2 };
}

export function measureRange(p: ProjectileParams, dt = 0.001): number {
  let x = 0, y = p.height_m;
  const vx = p.speed_mps * Math.cos(rad(p.angle_deg));
  let vy = p.speed_mps * Math.sin(rad(p.angle_deg));
  for (let i = 0; i < 300000; i++) {
    const px = x, py = y;
    const r = stepProjectile(x, y, vx, vy, dt);
    x = r.x; y = r.y; vy = r.vy;
    if (y <= 0 && vy < 0) return px + (py / (py - y)) * (x - px);
  }
  return NaN;
}