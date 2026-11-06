import { InclineParams, PendulumParams, ProjectileParams, Params,
         measureAcceleration, measurePeriod, measureRange } from "./physics";
import { AtwoodParams, SpringParams, measureAtwoodAcceleration, measureSpringPeriod } from "./physics2";
export type { Params };

export type Field = { key: string; label: string; min: number; max: number; step: number };
export type Template = {
  title: string; formula: string; fields: Field[]; metric: string; unit: string;
  measure: (p: Params) => number;
  predict: { param: string; also?: string[]; label?: string; factor: number; question: string; why: string };
};

export const TEMPLATES: Record<string, Template> = {
  block_on_incline: {
    title: "Block on an incline",
    formula: "a = g(\\sin\\theta - \\mu\\cos\\theta)",
    fields: [
      { key: "mass_kg", label: "Mass (kg)", min: 0.5, max: 20, step: 0.5 },
      { key: "angle_deg", label: "Angle (°)", min: 1, max: 75, step: 1 },
      { key: "friction_mu", label: "Friction μ", min: 0, max: 1.5, step: 0.05 },
    ],
    metric: "acceleration", unit: "m/s²",
    measure: (p) => measureAcceleration(p as InclineParams),
    predict: { param: "mass_kg", factor: 2,
      question: "If you double the block's mass, what happens to its acceleration?",
      why: "Mass cancels. Gravity's pull along the slope and the friction force both scale with mass, so a = g(sinθ − μcosθ) contains no m." },
  },
  pendulum: {
    title: "Simple pendulum",
    formula: "T = 4\\sqrt{L/g}\\,K\\!\\left(\\sin\\tfrac{\\theta_0}{2}\\right)",
    fields: [
      { key: "mass_kg", label: "Bob mass (kg)", min: 0.1, max: 5, step: 0.1 },
      { key: "length_m", label: "Length (m)", min: 0.2, max: 5, step: 0.1 },
      { key: "start_angle_deg", label: "Start angle (°)", min: 5, max: 80, step: 1 },
    ],
    metric: "period", unit: "s",
    measure: (p) => measurePeriod(p as PendulumParams),
    predict: { param: "mass_kg", factor: 2,
      question: "If you double the mass of the bob, what happens to the period?",
      why: "Mass cancels. The restoring force and the inertia both scale with mass, so θ'' = −(g/L)·sinθ has no m in it." },
  },
  projectile: {
    title: "Projectile motion",
    formula: "R = v\\cos\\theta\\cdot t,\\quad t = \\frac{v\\sin\\theta + \\sqrt{(v\\sin\\theta)^2 + 2gh}}{g}",
    fields: [
      { key: "speed_mps", label: "Speed (m/s)", min: 1, max: 50, step: 1 },
      { key: "angle_deg", label: "Angle (°)", min: 5, max: 85, step: 1 },
      { key: "height_m", label: "Launch height (m)", min: 0, max: 20, step: 0.5 },
    ],
    metric: "range", unit: "m",
    measure: (p) => measureRange(p as ProjectileParams),
    predict: { param: "speed_mps", factor: 2,
      question: "If you double the launch speed, what happens to the range?",
      why: "Range grows with the square of speed: double the speed means double the horizontal speed and double the time in the air, so about 4× the range from the ground." },
  },
  spring_mass: {
    title: "Spring and mass",
    formula: "T = 2\\pi\\sqrt{m/k}",
    fields: [
      { key: "mass_kg", label: "Mass (kg)", min: 0.1, max: 10, step: 0.1 },
      { key: "spring_k", label: "Spring constant k (N/m)", min: 5, max: 1000, step: 5 },
      { key: "amplitude_m", label: "Amplitude (m)", min: 0.01, max: 1, step: 0.01 },
    ],
    metric: "period", unit: "s",
    measure: (p) => measureSpringPeriod(p as SpringParams),
    predict: { param: "amplitude_m", factor: 2,
      question: "If you pull the mass back twice as far before letting go, what happens to the period?",
      why: "The period does not depend on the amplitude. A bigger stretch gives a bigger restoring force, but the mass also has further to travel, and the two cancel in T = 2π√(m/k)." },
  },
  atwood: {
    title: "Atwood machine",
    formula: "a = \\frac{|m_1 - m_2|\\,g}{m_1 + m_2}",
    fields: [
      { key: "m1_kg", label: "Mass m₁ (kg)", min: 0.1, max: 50, step: 0.1 },
      { key: "m2_kg", label: "Mass m₂ (kg)", min: 0.1, max: 50, step: 0.1 },
    ],
    metric: "acceleration", unit: "m/s²",
    measure: (p) => measureAtwoodAcceleration(p as AtwoodParams),
    predict: { param: "m1_kg", also: ["m2_kg"], label: "both masses", factor: 2,
      question: "If you double both masses, what happens to the acceleration?",
      why: "Only the ratio of the masses matters. In a = (m₁ − m₂)g / (m₁ + m₂), doubling both multiplies the top and the bottom by 2, so they cancel." },
  },
};
