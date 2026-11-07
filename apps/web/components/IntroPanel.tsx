"use client";
import { AudioLines, Calculator, Camera, ChevronRight, ImagePlus, LoaderCircle, MessageCircleQuestion, Orbit, Layers, Accessibility, ShieldCheck } from "lucide-react";
import type { Tab } from "@/lib/tabs";
import ExampleGallery from "@/components/ExampleGallery";

type Props = {
  onUpload: () => void;
  onCamera: () => void;
  onExample: (f: File) => void;
  onGo: (t: Tab) => void;
  reading: boolean;
  fileName: string | null;
};

function PrismArt() {
  return (
    <svg viewBox="0 0 540 340" role="img" className="mx-auto w-full max-w-[34rem]"
      aria-label="A photographed page enters a prism and splits into a simulation, an audio description and revision cards">
      <title>One photo in, three ways to learn out</title>
      {/* the photographed page */}
      <rect x="18" y="104" width="112" height="142" rx="8" className="fill-ivory-50 stroke-slate-300" strokeWidth="1.5" />
      <rect x="32" y="120" width="64" height="5" rx="2.5" className="fill-slate-200" />
      <rect x="32" y="132" width="80" height="5" rx="2.5" className="fill-slate-200" />
      <polyline points="34,208 100,208 100,160 34,208" fill="none" className="stroke-sage-600" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M52 208 a18 18 0 0 0 -4 -10" fill="none" className="stroke-wine-500" strokeWidth="2" />
      <rect x="32" y="222" width="56" height="5" rx="2.5" className="fill-slate-200" />
      {/* beam in */}
      <line x1="130" y1="175" x2="233" y2="175" className="stroke-slate-400" strokeWidth="4" strokeLinecap="round" />
      {/* the prism */}
      <polygon points="262,92 214,236 310,236" className="fill-sage-100 stroke-sage-600" strokeWidth="2.5" strokeLinejoin="round" />
      <line x1="233" y1="175" x2="286" y2="168" className="stroke-slate-400" strokeWidth="3" strokeLinecap="round" />
      {/* beams out */}
      <line x1="286" y1="168" x2="424" y2="90" className="stroke-sage-500" strokeWidth="4" strokeLinecap="round" />
      <line x1="286" y1="168" x2="424" y2="172" className="stroke-rose-400" strokeWidth="4" strokeLinecap="round" />
      <line x1="286" y1="168" x2="424" y2="254" className="stroke-wine-500" strokeWidth="4" strokeLinecap="round" />
      {/* the three results */}
      <g fontSize="14" fontWeight="600" textAnchor="middle">
        <rect x="428" y="72" width="100" height="36" rx="18" className="fill-sage-100 stroke-sage-500" />
        <text x="478" y="95" className="fill-sage-800">Simulate</text>
        <rect x="428" y="154" width="100" height="36" rx="18" className="fill-rose-100 stroke-rose-400" />
        <text x="478" y="177" className="fill-rose-800">Listen</text>
        <rect x="428" y="236" width="100" height="36" rx="18" className="fill-wine-100 stroke-wine-400" />
        <text x="478" y="259" className="fill-wine-800">Revise</text>
      </g>
    </svg>
  );
}

const WAYS: { id: Tab; title: string; body: string; icon: typeof Orbit; tone: string }[] = [
  {
    id: "simulation", title: "Simulate", icon: Orbit, tone: "bg-sage-200 text-sage-800",
    body: "Photograph a pendulum, a ramp, a launch, a spring or a pulley and watch it move. Drag the sliders, make a prediction, and see the result verified against the equation."
  },
  {
    id: "study", title: "Revise", icon: Layers, tone: "bg-wine-100 text-wine-800",
    body: "A board photo or page of notes becomes clear notes, flashcards and a short quiz. Cards you miss come back sooner."
  },
  {
    id: "accessibility", title: "Listen", icon: Accessibility, tone: "bg-rose-100 text-rose-800",
    body: "Diagrams, charts and equations are described layer by layer and read aloud, with every claim checked against the image."
  },
];

const CHECKS = [
  {
    icon: Calculator, title: "Physics is checked by maths",
    body: "Each simulation is compared with the textbook equation, solved separately in SymPy. You only see Verified when the two agree."
  },
  {
    icon: AudioLines, title: "Equations are read by rules",
    body: "Spoken maths comes from fixed rules, not from a model's guess, so a formula is read the same way every time."
  },
  {
    icon: ShieldCheck, title: "Descriptions are fact-checked",
    body: "A second pass compares each description with the image and flags anything it cannot support, including numbers that are not in the picture."
  },
  {
    icon: MessageCircleQuestion, title: "Missing values are never invented",
    body: "If a mass or an angle is not in your diagram, Prism asks you for it instead of making one up."
  },
];

export default function IntroPanel({ onUpload, onCamera, onExample, onGo, reading, fileName }: Props) {
  const toChecks = () => document.getElementById("checks")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="mx-auto w-full max-w-5xl space-y-20 pb-6 sm:space-y-28">
      <section className="grid items-center gap-10 pt-2 lg:grid-cols-[1.05fr_1fr] lg:gap-6">
        <div className="space-y-6">
          <h1 className="font-display text-4xl leading-[1.08] tracking-tight text-sage-900 sm:text-5xl xl:text-6xl">
            Turn Concepts Into Clarity, Visualize Your Learning
          </h1>
          <p className="max-w-[52ch] text-lg leading-relaxed text-slate-700">
            Prism reads a diagram, a board or a page of notes from a photo. Then it lets you play with it, listen to it
            and revise it, and it checks its own work before you rely on it.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-primary w-full sm:w-auto" onClick={onUpload} disabled={reading}>
              {reading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
              {reading ? "Reading your image…" : "Upload an image"}
            </button>
            <button className="btn-quiet w-full sm:hidden" onClick={onCamera} disabled={reading}>
              <Camera className="h-4 w-4" aria-hidden="true" /> Take a photo
            </button>
            <button className="btn-quiet w-full sm:w-auto" onClick={toChecks}>How Prism checks its work</button>
          </div>
          <p className="text-sm text-slate-600" role="status">
            {reading && fileName ? `Reading ${fileName}. This can take up to a minute on the free model.` : "JPEG, PNG or WebP, up to 8 MB."}
          </p>
        </div>
        <PrismArt />
      </section>

      <section aria-labelledby="ways" className="space-y-8">
        <div className="max-w-xl space-y-2">
          <h2 id="ways" className="font-display text-3xl text-sage-900">One photo, three ways in</h2>
          <p className="leading-relaxed text-slate-700">Upload once. Open whichever view suits how you want to learn.</p>
        </div>
        <ul className="space-y-3">
          {WAYS.map(({ id, title, body, icon: Icon, tone }) => (
            <li key={id}>
              <button onClick={() => onGo(id)}
                className="group flex w-full items-center gap-4 rounded-2xl border bg-ivory-50/70 p-4 text-left transition-colors hover:border-sage-400 hover:bg-ivory-50 sm:gap-6 sm:p-5">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tone}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-2xl text-sage-900">{title}</span>
                  <span className="mt-1 block max-w-[62ch] leading-relaxed text-slate-700">{body}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-sage-600 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section id="checks" aria-labelledby="checks-title" className="scroll-mt-24 space-y-8">
        <div className="max-w-xl space-y-2">
          <h2 id="checks-title" className="font-display text-3xl text-sage-900">How Prism checks its work</h2>
          <p className="leading-relaxed text-slate-700">A model reads your image, but it never gets the last word.</p>
        </div>
        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {CHECKS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sage-100 text-sage-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-semibold text-sage-900">{title}</h3>
                <p className="mt-1 leading-relaxed text-slate-700">{body}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="rounded-2xl bg-sage-100/80 p-5 leading-relaxed text-sage-900">
          Simulations work today for a block on an incline, a pendulum, a projectile, a spring and mass, and an Atwood machine. Any other diagram still gets a
          fact-checked description and a study pack.
        </p>
      </section>

      <section aria-labelledby="try" className="space-y-6">
        <div className="max-w-xl space-y-2">
          <h2 id="try" className="font-display text-3xl text-sage-900">No photo handy? Try an example</h2>
          <p className="leading-relaxed text-slate-700">Pick one and Prism reads it exactly as it would read yours.</p>
        </div>
        <ExampleGallery onExample={onExample} disabled={reading} />
      </section>


    </div>
  );
}
