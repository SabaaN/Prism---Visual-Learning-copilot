const G = 9.81;

// ---------- spring and mass (horizontal, frictionless) ----------
export type SpringParams = { mass_kg: number; spring_k: number; amplitude_m: number };

// semi-implicit Euler: x'' = -(k/m) x
export function stepSpring(p: SpringParams, x: number, v: number, dt: number) {
  const v2 = v - (p.spring_k / p.mass_kg) * x * dt;
  return { x: x + v2 * dt, v: v2 };
}

// time for the first pass through equilibrium (x = 0), times 4 = period
export function measureSpringPeriod(p: SpringParams, dt = 0.0005): number {
  let x = p.amplitude_m, v = 0, t = 0;
  while (t < 60) {
    const prev = x;
    const r = stepSpring(p, x, v, dt);
    x = r.x; v = r.v; t += dt;
    if (x <= 0) return 4 * (t - dt + (prev / (prev - x)) * dt);
  }
  return NaN;
}

// ---------- Atwood machine ----------
// The string is modelled as a very stiff damped spring that can only pull. Nothing here uses
// a = (m1 - m2) g / (m1 + m2), so the SymPy check against that formula is an independent test.
export type AtwoodParams = { m1_kg: number; m2_kg: number };
export type AtwoodState = { x1: number; v1: number; x2: number; v2: number };   // x = distance moved down (m)

const KS = 5e4;
export const atwoodStart = (): AtwoodState => ({ x1: 0, v1: 0, x2: 0, v2: 0 });

export function stepAtwood(p: AtwoodParams, s: AtwoodState, dt: number): AtwoodState {
  const mu = (p.m1_kg * p.m2_kg) / (p.m1_kg + p.m2_kg);
  const c = 2 * Math.sqrt(KS * mu);
  const stretch = s.x1 + s.x2;                       // > 0 when the string is longer than its rest length
  const T = Math.max(0, KS * stretch + c * (s.v1 + s.v2));
  const v1 = s.v1 + (G - T / p.m1_kg) * dt;
  const v2 = s.v2 + (G - T / p.m2_kg) * dt;
  return { x1: s.x1 + v1 * dt, v1, x2: s.x2 + v2 * dt, v2 };
}

export function atwoodTension(p: AtwoodParams, s: AtwoodState): number {
  const mu = (p.m1_kg * p.m2_kg) / (p.m1_kg + p.m2_kg);
  return Math.max(0, KS * (s.x1 + s.x2) + 2 * Math.sqrt(KS * mu) * (s.v1 + s.v2));
}

// a = 2s / T² from the distance covered in T seconds
export function measureAtwoodAcceleration(p: AtwoodParams, T = 1, dt = 1e-4): number {
  let s = atwoodStart();
  const n = Math.round(T / dt);
  for (let i = 0; i < n; i++) s = stepAtwood(p, s, dt);
  return Math.abs((2 * s.x1) / (T * T));
}
