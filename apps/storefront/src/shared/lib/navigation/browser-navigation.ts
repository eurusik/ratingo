interface HistoryEntry {
  key: string;
  index: number;
}

export interface BrowserNavigateEvent extends Event {
  navigationType: 'push' | 'replace' | 'reload' | 'traverse';
  canIntercept: boolean;
  hasUAVisualTransition?: boolean;
  destination: HistoryEntry & { url: string };
  intercept: (options: { scroll: 'manual'; focusReset: 'manual' }) => void;
}

interface BrowserNavigation extends EventTarget {
  currentEntry: HistoryEntry | null;
}

export function browserNavigation(): BrowserNavigation | undefined {
  return (globalThis as { navigation?: BrowserNavigation }).navigation;
}

export function currentEntryKey(): string | undefined {
  return browserNavigation()?.currentEntry?.key;
}
