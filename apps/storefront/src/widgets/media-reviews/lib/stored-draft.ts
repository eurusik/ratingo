const DRAFT_KEY_PREFIX = 'ratingo:draft:';

export function readStoredDraft<Draft>(key: string): Partial<Draft> | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY_PREFIX + key);
    return raw ? (JSON.parse(raw) as Partial<Draft>) : null;
  } catch {
    return null;
  }
}

export function storeDraft<Draft>(key: string, draft: Draft | null): void {
  try {
    if (draft) window.sessionStorage.setItem(DRAFT_KEY_PREFIX + key, JSON.stringify(draft));
    else window.sessionStorage.removeItem(DRAFT_KEY_PREFIX + key);
  } catch {
    return;
  }
}
