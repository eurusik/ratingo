const VISIT_MARK_KEY = 'visit';

interface VisitMark {
  openedAt: number;
  visitNumber: number;
}

function stateOfEntry(): Record<string, unknown> {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
}

function isFromThisPageLoad(mark: unknown): mark is VisitMark {
  return (
    typeof mark === 'object' &&
    mark !== null &&
    (mark as Partial<VisitMark>).openedAt === performance.timeOrigin
  );
}

export function markedVisitNumber(): number | null {
  const mark = stateOfEntry()[VISIT_MARK_KEY];
  return isFromThisPageLoad(mark) ? mark.visitNumber : null;
}

export function markVisit(visitNumber: number): void {
  if (markedVisitNumber() === visitNumber) return;
  const mark: VisitMark = { openedAt: performance.timeOrigin, visitNumber };
  window.history.replaceState({ ...stateOfEntry(), [VISIT_MARK_KEY]: mark }, '');
}
