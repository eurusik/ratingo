import { checkLookOf, pendingSettleOf, slotMotionOf } from './up-next-card-motion';
import { upNextItem } from './up-next-item.fixture';

const item = upNextItem({ id: 'tulsa', remainingAired: 1 });
const held = { item, index: 0 };

describe('card motion', () => {
  it('draws the check while the mark is saving and keeps it through a caught-up collapse', () => {
    expect(checkLookOf({ item })).toBe('idle');
    expect(
      checkLookOf({
        item,
        state: { ...held, phase: 'locked', outcome: 'caughtUp', isTimeUp: false, canReveal: false },
      }),
    ).toBe('marked');
    expect(checkLookOf({ item, state: { ...held, phase: 'leaving', outcome: 'caughtUp' } })).toBe(
      'marked',
    );
    expect(checkLookOf({ item, state: { ...held, phase: 'leaving' } })).toBe('idle');
    expect(checkLookOf({ item, state: { ...held, phase: 'failed' } })).toBe('failed');
  });

  it('settles each motion after its own duration', () => {
    expect(pendingSettleOf({ item, state: { ...held, phase: 'leaving' } })).toEqual({
      type: 'collapsed',
      afterMs: 520,
    });
    expect(pendingSettleOf({ item, state: { ...held, phase: 'failed' } })).toEqual({
      type: 'failShown',
      afterMs: 400,
    });
    expect(pendingSettleOf({ item, isReturning: true })).toEqual({
      type: 'returned',
      afterMs: 520,
    });
    expect(pendingSettleOf({ item })).toBeNull();
  });

  it('lets a collapse or a reopen win over the entry', () => {
    expect(slotMotionOf({ item, state: { ...held, phase: 'leaving' } }, true)).toBe('leaving');
    expect(slotMotionOf({ item, isReturning: true }, true)).toBe('returning');
    expect(slotMotionOf({ item }, true)).toBe('entering');
    expect(slotMotionOf({ item }, false)).toBeNull();
  });
});
