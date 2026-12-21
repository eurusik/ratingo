import fc from 'fast-check';
import type { ReactionState } from '@/shared/api';
import { REACTIONS, isReaction, withReaction } from './reaction';

const NONE = { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 0, think: 0 };

const stateArb: fc.Arbitrary<ReactionState> = fc
  .record({
    others: fc.record({
      heart: fc.nat(50),
      laugh: fc.nat(50),
      wow: fc.nat(50),
      sad: fc.nat(50),
      fire: fc.nat(50),
      think: fc.nat(50),
    }),
    otherPeople: fc.nat(50),
    mine: fc.uniqueArray(fc.constantFrom(...REACTIONS)),
  })
  .map(({ others, otherPeople, mine }) => ({
    reactions: mine.reduce((counts, kind) => ({ ...counts, [kind]: counts[kind] + 1 }), others),
    reactorsCount: otherPeople + (mine.length > 0 ? 1 : 0),
    myReactions: mine,
  }));

describe('withReaction', () => {
  it('counts the viewer once however many reactions they leave', () => {
    const first = withReaction(
      { reactions: NONE, reactorsCount: 2, myReactions: [] },
      'heart',
      true,
    );
    const second = withReaction(first, 'fire', true);

    expect(second).toEqual({
      reactions: { ...NONE, heart: 1, fire: 1 },
      reactorsCount: 3,
      myReactions: ['heart', 'fire'],
    });
    expect(withReaction(second, 'heart', false).reactorsCount).toBe(3);
  });

  it('changes nothing when the reaction is already in the asked state', () => {
    fc.assert(
      fc.property(stateArb, fc.constantFrom(...REACTIONS), (state, kind) => {
        expect(withReaction(state, kind, state.myReactions.includes(kind))).toBe(state);
      }),
    );
  });

  it('is undone by the opposite change', () => {
    fc.assert(
      fc.property(stateArb, fc.constantFrom(...REACTIONS), (state, kind) => {
        const isOn = state.myReactions.includes(kind);
        const undone = withReaction(withReaction(state, kind, !isOn), kind, isOn);

        expect(undone.reactions).toEqual(state.reactions);
        expect(undone.reactorsCount).toBe(state.reactorsCount);
        expect(new Set(undone.myReactions)).toEqual(new Set(state.myReactions));
      }),
    );
  });
});

describe('isReaction', () => {
  it('accepts only the six kinds', () => {
    expect(REACTIONS.every(isReaction)).toBe(true);
    expect([null, '', 'like', 1].some(isReaction)).toBe(false);
  });
});
