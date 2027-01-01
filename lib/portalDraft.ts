type Draft = { role: "student" | "guardian" | "teacher"; studentId: string; className: string; name: string; email: string };
const key = (owner: string) => "elvarin-portal-draft-v1:" + owner;
const MAX_AGE = 30 * 60 * 1000;
export function clearDraft(owner: string) {
  try { sessionStorage.removeItem(key(owner)); } catch {}
}
export function loadDraft(owner: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(key(owner));
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || !Number.isFinite(d.savedAt) || Date.now() - d.savedAt > MAX_AGE ||
        !["student","guardian","teacher"].includes(d.role) ||
        !["studentId","className","name","email"].every(k => typeof d[k] === "string")) {
      clearDraft(owner); return null;
    }
    return {role:d.role, studentId:d.studentId, className:d.className, name:d.name, email:d.email};
  } catch { clearDraft(owner); return null; }
}
export function saveDraft(owner: string, draft: Draft) {
  try {
    if (!draft.studentId && !draft.className && !draft.name && !draft.email) { clearDraft(owner); return; }
    sessionStorage.setItem(key(owner), JSON.stringify({...draft, savedAt: Date.now()}));
  } catch {}
}
