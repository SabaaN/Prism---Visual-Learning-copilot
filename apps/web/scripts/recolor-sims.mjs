// Run from apps/web:  node scripts/recolor-sims.mjs
// Swaps the hard-coded canvas colours in the simulations for the Prism palette. Safe to run twice.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const MAP = {
  "#38bdf8": "#86a07f", // block / bob / projectile fill  -> sage 400
  "#0369a1": "#425644", // block / bob outline            -> sage 700
  "#e2e8f0": "#efe9d8", // incline body, launch platform  -> ivory
  "#475569": "#5a5f52", // incline outline, pivot bar     -> warm grey
  "#94a3b8": "#a09c8c", // ground line, dashed guides     -> warm grey
  "#334155": "#2f3a31", // text, pivot dot                -> deep sage
  "#64748b": "#7a7a6c", // pendulum string                -> warm grey
  "#16a34a": "#526c53", // normal force, tension, range   -> sage 600
  "#dc2626": "#7c3047", // friction                       -> burgundy
  "#9333ea": "#bb7180", // weight components, velocity    -> dusty pink
  "#ea580c": "#344537", // weight (mg)                    -> deep sage
};

let changed = 0;
for (const f of ["components/InclineSim.tsx", "components/PendulumSim.tsx", "components/ProjectileSim.tsx"]) {
  if (!existsSync(f)) { console.log(`skipped (not found): ${f}`); continue; }
  let text = readFileSync(f, "utf8");
  let n = 0;
  for (const [from, to] of Object.entries(MAP)) {
    const re = new RegExp(from, "gi");
    text = text.replace(re, () => { n++; return to; });
  }
  writeFileSync(f, text, "utf8");
  console.log(`${f}: ${n} colour(s) replaced`);
  changed += n;
}
console.log(changed ? "Done." : "Nothing to change (already recoloured?).");
