import fc from 'fast-check';
import { importReviewHint } from './import-review-hint';

const summaryArb = fc.record({
  missingTitles: fc.nat({ max: 5000 }),
  showsWithoutProgress: fc.nat({ max: 5000 }),
  hintDismissed: fc.boolean(),
});

describe('importReviewHint', () => {
  it('shows only while something waits and the user has not closed it', () => {
    fc.assert(
      fc.property(summaryArb, (summary) => {
        const waits = summary.missingTitles + summary.showsWithoutProgress > 0;
        expect(importReviewHint(summary) !== null).toBe(waits && !summary.hintDismissed);
      }),
    );
  });

  it('counts everything that waits', () => {
    fc.assert(
      fc.property(summaryArb, (summary) => {
        const hint = importReviewHint({ ...summary, hintDismissed: false });
        if (hint) expect(hint.count).toBe(summary.missingTitles + summary.showsWithoutProgress);
      }),
    );
  });

  it('names the kind that waits', () => {
    const open = { hintDismissed: false };
    expect(importReviewHint({ ...open, missingTitles: 37, showsWithoutProgress: 0 })?.kind).toBe(
      'missing',
    );
    expect(importReviewHint({ ...open, missingTitles: 0, showsWithoutProgress: 12 })?.kind).toBe(
      'shows',
    );
    expect(importReviewHint({ ...open, missingTitles: 37, showsWithoutProgress: 12 })?.kind).toBe(
      'waiting',
    );
  });

  it('stays hidden before the counts arrive', () => {
    expect(importReviewHint(undefined)).toBeNull();
  });
});
