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