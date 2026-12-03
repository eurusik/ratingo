import type { SwipeReveal } from './swipe-reveal';

const SWIPE_HINT_KEY = 'ratingo:swipe-hint';
const LEARNED = 'learned';
const MAX_HINTS = 3;
const HINT_DELAY_MS = 700;
const COARSE_POINTER_QUERY = '(pointer: coarse)';
const AREA_CLEAR_OF_HEADER_AND_TAB_BAR = '-64px 0px -112px 0px';

let isPlayedThisPage = false;

function readHintRecord(): string | null {
  try {
    return window.localStorage.getItem(SWIPE_HINT_KEY);
  } catch {
    return LEARNED;
  }
}

function writeHintRecord(value: string): void {
  try {
    window.localStorage.setItem(SWIPE_HINT_KEY, value);
  } catch {
    return;
  }
}

function hintsShown(): number | null {
  const record = readHintRecord();
  if (record === LEARNED) return null;
  const shown = Number(record ?? 0);
  return Number.isInteger(shown) ? shown : null;
}

export function isSwipeHintDue(): boolean {
  if (isPlayedThisPage) return false;
  const shown = hintsShown();
  return shown !== null && shown < MAX_HINTS;
}

export function claimSwipeHint(): boolean {
  if (!isSwipeHintDue()) return false;
  isPlayedThisPage = true;
  writeHintRecord(String((hintsShown() ?? 0) + 1));
  return true;
}

export function rememberSwipeLearned(): void {
  isPlayedThisPage = true;
  if (readHintRecord() !== LEARNED) writeHintRecord(LEARNED);
}

type Peekable = Pick<SwipeReveal, 'canPeek' | 'peek'>;

const visibleRows = new Map<HTMLElement, Peekable>();
const watchers = new Set<IntersectionObserver>();
let pickTimer: ReturnType<typeof setTimeout> | undefined;

function topmost(rows: [HTMLElement, Peekable][]): Peekable | undefined {
  const byTop = rows.map(([row, reveal]) => ({ top: row.getBoundingClientRect().top, reveal }));
  byTop.sort((a, b) => a.top - b.top);
  return byTop[0]?.reveal;
}

function stopWatching(): void {
  watchers.forEach((watcher) => watcher.disconnect());
  watchers.clear();
  visibleRows.clear();
}

function peekTopmostVisibleRow(): void {
  if (document.visibilityState !== 'visible') return;
  const candidate = topmost([...visibleRows].filter(([, reveal]) => reveal.canPeek()));
  if (!candidate) return;
  if (claimSwipeHint()) candidate.peek();
  stopWatching();
}

function waitForListToSettle(): void {
  clearTimeout(pickTimer);
  pickTimer = setTimeout(peekTopmostVisibleRow, HINT_DELAY_MS);
}

export function playSwipeHintWhenSeen(row: HTMLElement, reveal: Peekable): () => void {
  const canHint =
    isSwipeHintDue() &&
    typeof IntersectionObserver !== 'undefined' &&
    window.matchMedia(COARSE_POINTER_QUERY).matches;
  if (!canHint) return () => undefined;

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) visibleRows.set(row, reveal);
      else visibleRows.delete(row);
      waitForListToSettle();
    },
    { threshold: 1, rootMargin: AREA_CLEAR_OF_HEADER_AND_TAB_BAR },
  );
  watchers.add(observer);
  observer.observe(row);
  return () => {
    observer.disconnect();
    watchers.delete(observer);
    visibleRows.delete(row);
  };
}
