export const speechSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string, rate: number, onEnd: () => void) {
  stopSpeech();
  const parts = text.match(/[^.!?;]+[.!?;]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.rate = rate;
    if (i === parts.length - 1) u.onend = onEnd;
    u.onerror = onEnd;
    window.speechSynthesis.speak(u);
  });
}
export const pauseSpeech = () => window.speechSynthesis.pause();
export const resumeSpeech = () => window.speechSynthesis.resume();
export const stopSpeech = () => { if (speechSupported()) window.speechSynthesis.cancel(); };