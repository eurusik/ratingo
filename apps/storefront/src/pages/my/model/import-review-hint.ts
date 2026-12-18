import type { ImportReviewSummary } from '@/shared/api';

export type ImportReviewHintKind = 'missing' | 'shows' | 'waiting';

export interface ImportReviewHint {
  kind: ImportReviewHintKind;
  count: number;
}

export function importReviewHint(summary: ImportReviewSummary | undefined): ImportReviewHint | null {
  if (!summary || summary.hintDismissed) return null;
  const { missingTitles, showsWithoutProgress } = summary;
  if (missingTitles > 0 && showsWithoutProgress > 0) {
    return { kind: 'waiting', count: missingTitles + showsWithoutProgress };
  }
  if (missingTitles > 0) return { kind: 'missing', count: missingTitles };
  if (showsWithoutProgress > 0) return { kind: 'shows', count: showsWithoutProgress };
  return null;
}
