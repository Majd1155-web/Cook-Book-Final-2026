/** sessionStorage handoff: AI output → prefilled recipe editor. */
import type { AiRecipeDraft } from "./ai";

const KEY = "salt-ember-recipe-draft";

export function storeDraft(draft: AiRecipeDraft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    /* private mode — the editor will just open empty */
  }
}

export function takeDraft(): AiRecipeDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    return JSON.parse(raw) as AiRecipeDraft;
  } catch {
    return null;
  }
}
