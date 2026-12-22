import type { ReactionCounts } from '@/shared/api';
import { visibleChips } from './visible-chips';

const counts = (extra: Partial<ReactionCounts>): ReactionCounts => ({
  heart: 0,
  laugh: 0,
  wow: 0,
  sad: 0,
  fire: 0,
  think: 0,
  ...extra,
});

describe('visibleChips', () => {
  it('leaves out kinds nobody used', () => {
    expect(visibleChips({ reactions: counts({ sad: 2 }), myReactions: [] }, 4)).toEqual({
      shown: ['sad'],
      hiddenCount: 0,
    });
  });

  it('keeps the most used kinds in the fixed order, so chips never swap places', () => {
    const reactions = counts({ heart: 3, laugh: 20, wow: 1, sad: 2, fire: 50 });

    expect(visibleChips({ reactions, myReactions: [] }, 3)).toEqual({
      shown: ['heart', 'laugh', 'fire'],
      hiddenCount: 2,
    });
  });

  it('always shows the viewer’s own reactions, even the rarest ones', () => {
    const reactions = counts({ heart: 30, laugh: 20, think: 1, sad: 1 });

    expect(visibleChips({ reactions, myReactions: ['think'] }, 2)).toEqual({
      shown: ['heart', 'think'],
      hiddenCount: 2,
    });
    expect(visibleChips({ reactions, myReactions: ['think', 'sad', 'laugh'] }, 2)).toEqual({
      shown: ['laugh', 'sad', 'think'],
      hiddenCount: 1,
    });
  });
});
