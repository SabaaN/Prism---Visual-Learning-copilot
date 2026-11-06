"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { API } from "@/lib/api";
import { TABS, type Tab } from "@/lib/tabs";

type Backend = "checking" | "offline" | "online";

// local time with a blinking dot; the dot turns red and stops blinking if the backend cannot be reached
function StatusPill() {
  const [backend, setBackend] = useState<Backend>("checking");
  const [time, setTime] = useState("");

  useEffect(() => {
    let alive = true;
    const check = () =>
      fetch(`${API}/health`)
        .then((r) => r.json())
        .then(() => alive && setBackend("online"))
        .catch(() => alive && setBackend("offline"));
    check();
    const id = window.setInterval(check, 20000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);

  useEffect(() => {                      // set after mount so the server and browser never disagree about the time
    const tick = () => setTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = window.setInterval(tick, 10000);
    return () => window.clearInterval(id);
  }, []);

  const offline = backend === "offline";
  return (
    <span
      role="status"
      title={offline ? "Backend offline. Start the API: uvicorn main:app --reload (in apps\\api)" : "Your local time"}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium tabular-nums ${
        offline ? "border-rose-300 bg-rose-50 text-rose-800" : "border-sage-300 bg-sage-50 text-sage-800"}`}
    >
      <span aria-hidden="true"
            className={`h-2 w-2 rounded-full ${offline ? "bg-rose-500" : backend === "checking" ? "bg-slate-400" : "blink-dot bg-sage-500"}`} />
      <span className="min-w-[3.2rem] text-center">{time || "--:--"}</span>
      {offline && <span>Backend offline</span>}
    </span>
  );
}

function Logo() {
  return (
    <span className="flex items-center gap-3">
      <Image src="/images/logo.jpg" alt="" width={40} height={40} priority
             className="h-10 w-10 rounded-xl object-cover ring-1 ring-sage-300" />
      <span className="leading-none">
        <span className="block font-display text-2xl text-sage-900">Prism</span>
        <span className="mt-0.5 hidden text-[0.7rem] text-slate-600 sm:block">Visual Learning Copilot</span>
      </span>
    </span>
  );
}

function NavList({ tab, suggested, weak, onSelect }: {
  tab: Tab; suggested: Tab | null; weak: string[]; onSelect: (t: Tab) => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-3">
        {TABS.map(({ id, label, hint, icon: Icon, soon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => onSelect(id)}
              aria-current={active ? "page" : undefined}
              className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                active ? "bg-wine-600 text-ivory-50" : "text-sage-900 hover:bg-sage-200/60"}`}
            >
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                active ? "bg-wine-700/60" : "bg-sage-200/70 text-sage-700"}`}>
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[0.95rem] font-semibold">
                  {label}
                  {soon && (
                    <span className={`rounded-full px-2 py-0.5 text-[0.65rem] font-medium ${
                      active ? "bg-ivory-50/20 text-ivory-50" : "bg-rose-100 text-rose-800"}`}>Soon</span>
                  )}
                  {suggested === id && !active && (
                    <>
                      <span aria-hidden="true" title="Suggested for your image" className="h-2 w-2 rounded-full bg-rose-500" />
                      <span className="sr-only">(suggested for your image)</span>
                    </>
                  )}
                </span>
                <span className={`block truncate text-xs ${active ? "text-ivory-100/85" : "text-slate-600"}`}>{hint}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* <div className="border-t p-4">
        <p className="text-xs font-semibold text-sage-800">Focusing on</p>
        {weak.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {weak.map((w) => (
              <li key={w} className="rounded-full bg-rose-100 px-2.5 py-1 text-xs text-rose-800">{w}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Topics you find hard will show up here, and Prism will bring them back first.
          </p>
        )}
      </div> */}
    </div>
  );
}

export default function Shell({ tab, onTab, suggested, weak, children }: {
  tab: Tab; onTab: (t: Tab) => void; suggested: Tab | null; weak: string[]; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  const select = (t: Tab) => { onTab(t); setOpen(false); window.scrollTo({ top: 0 }); };

  return (
    <div className="relative z-10 flex min-h-dvh flex-col">
      <a href="#main"
         className="sr-only z-[60] rounded-full bg-wine-600 px-4 py-2 text-ivory-50 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-ivory-100/85 px-4 backdrop-blur md:px-6">
        <div className="flex items-center gap-3">
          <button className="grid h-10 w-10 place-items-center rounded-xl text-sage-900 hover:bg-sage-100 md:hidden"
                  onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
            <Menu className="h-5 w-5" />
          </button>
          <button onClick={() => select("intro")} aria-label="Prism, go to introduction" className="rounded-xl text-left">
            <Logo />
          </button>
        </div>
        <StatusPill />
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-72 shrink-0 border-r bg-sage-100/70 backdrop-blur md:block">
          <NavList tab={tab} suggested={suggested} weak={weak} onSelect={select} />
        </aside>

        {open && (
          <div className="fixed inset-0 z-50 md:hidden">
            <button aria-label="Close menu" className="absolute inset-0 bg-sage-900/40" onClick={() => setOpen(false)} />
            <aside className="relative flex h-full w-[80%] max-w-xs flex-col border-r bg-ivory-100 shadow-xl">
              <div className="flex h-16 items-center justify-between border-b px-4">
                <Logo />
                <button autoFocus className="grid h-10 w-10 place-items-center rounded-xl hover:bg-sage-100"
                        onClick={() => setOpen(false)} aria-label="Close menu">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1 bg-sage-100/70">
                <NavList tab={tab} suggested={suggested} weak={weak} onSelect={select} />
              </div>
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <main id="main" className="flex-1 px-4 py-6 sm:px-8 sm:py-10 lg:px-12">{children}</main>
          <footer className="border-t bg-ivory-100/85 px-4 py-5 text-xs text-slate-600 sm:px-8 lg:px-12">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <p><span className="font-display text-sm text-sage-900">Prism</span> · Visual Learning Copilot</p>
              <p>Sadaf Naveed · Shaheer Nadeem · Hamza Irfan</p>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
