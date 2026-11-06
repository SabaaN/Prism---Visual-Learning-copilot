import { Accessibility, Compass, Layers, MessageCircle, Orbit, type LucideIcon } from "lucide-react";

export type Tab = "intro" | "simulation" | "study" | "accessibility" | "chat";

export const TABS: { id: Tab; label: string; hint: string; icon: LucideIcon; soon?: boolean }[] = [
  { id: "intro", label: "Introduction", hint: "What Prism does", icon: Compass },
  { id: "simulation", label: "Simulation", hint: "Play with the physics", icon: Orbit },
  { id: "study", label: "Study pack", hint: "Notes, flashcards, quiz", icon: Layers },
  { id: "accessibility", label: "Accessibility", hint: "Listen and read", icon: Accessibility },
  { id: "chat", label: "Chatbot", hint: "Study questions", icon: MessageCircle, soon: true },
];
