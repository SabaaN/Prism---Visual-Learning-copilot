export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export function studentId(): string {
  try {
    let id = localStorage.getItem("prism_student");
    if (!id) {
      id = crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem("prism_student", id);
    }
    return id;
  } catch {
    return "anonymous-demo";
  }
}

export type ErrorType = "wrong_prediction" | "quiz_miss" | "recall_fail";

export async function getMemory(): Promise<{ weak: string[] }> {
  try {
    const r = await fetch(`${API}/memory?student_id=${studentId()}`);
    if (r.ok) return await r.json();
  } catch { /* backend offline */ }
  return { weak: [] };
}

export async function postEvent(topic: string, error_type: ErrorType) {
  try {
    await fetch(`${API}/memory/event`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student_id: studentId(), topic, error_type }),
    });
  } catch { /* backend offline */ }
}