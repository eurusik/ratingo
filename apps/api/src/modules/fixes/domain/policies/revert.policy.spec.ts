import {
  FixEntityKind,
  FixField,
  FixReason,
  FixReviewMode,
  FixState,
} from '../constants/fix.constants';
import { OverrideState, RevisionOrigin, ValueOrigin } from '../constants/override.constants';
import type { StoredOverride } from '../entities/stored-override.entity';
import { FixConflict, FixTransitionProblem } from '../errors/fix.errors';

import { decideRewoundFix, planRevert, type Revert, type RevertibleChange } from './revert.policy';

const NO_REASON = { code: null, note: null };

const override: StoredOverride = {
  id: 'row',
  mediaItemId: 'media',
  entityKind: FixEntityKind.MEDIA,
  field: FixField.MEDIA_OVERVIEW,
  address: null,
  anchor: null,
  state: OverrideState.ACTIVE,
  value: 'Друге',
  sourceValue: 'Source',
  sourceChangedAt: null,
  detachedAt: null,
  detachedReason: null,
  headSeq: 2,
};

const first: RevertibleChange = {
  seq: 1,
  origin: RevisionOrigin.DIRECT,
  restoresBeforeSeq: null,
  replacedText: null,
};
const second: RevertibleChange = { ...first, seq: 2, replacedText: 'Перше' };

function plan(over: Partial<Revert> = {}): ReturnType<typeof planRevert> {
  return planRevert({
    override,
    storedText: 'Друге',
    history: [first, second],
    seq: 2,
    expectedHeadSeq: 2,
    actorId: 'admin',
    reason: NO_REASON,
    ...over,
  });
}

describe('planRevert', () => {
  it('returns our previous text and writes down what it cancelled', () => {
    expect(plan()).toMatchObject({
      text: 'Перше',
      override: { state: OverrideState.ACTIVE, value: 'Перше', headSeq: 3 },
      revision: {
        seq: 3,
        origin: RevisionOrigin.REVERT,
        valueBefore: 'Друге',
        beforeOrigin: ValueOrigin.OVERRIDE,
        valueAfter: 'Перше',
        restoresBeforeSeq: 2,
        fixId: null,
      },
      rewind: { cancelledSeqs: [2], returnedSeqs: [] },
    });
  });

  it('returns the text of the source as the source has it now', () => {
    expect(plan({ seq: 1, override: { ...override, sourceValue: 'New source' } })).toMatchObject({
      text: 'New source',
      override: { state: OverrideState.RELEASED, value: null },
      revision: { valueAfter: null, sourceValue: 'New source' },
    });
  });

  it('puts a hidden text aside for good when nothing of ours is left', () => {
    const hidden: StoredOverride = { ...override, state: OverrideState.DETACHED };

    expect(plan({ override: hidden, storedText: null })).toMatchObject({
      override: { state: OverrideState.DETACHED, value: 'Перше' },
    });
    expect(plan({ override: hidden, storedText: null, seq: 1 })).toMatchObject({
      override: { state: OverrideState.ARCHIVED, value: null },
    });
  });

  it.each<[string, Partial<Revert>, string]>([
    ['somebody changed the text meanwhile', { expectedHeadSeq: 1 }, FixConflict.HISTORY_CHANGED],
    [
      'it is reverted already',
      {
        history: [first, second, { ...first, seq: 3, origin: 'revert', restoresBeforeSeq: 2 }],
        override: { ...override, headSeq: 3 },
        expectedHeadSeq: 3,
      },
      FixConflict.ALREADY_REVERTED,
    ],
    [
      'the site only moved the text',
      { history: [first, { ...second, origin: RevisionOrigin.RELOCATE }] },
      FixConflict.CANNOT_REVERT,
    ],
    [
      'the text is put aside for good',
      { override: { ...override, state: OverrideState.ARCHIVED } },
      FixConflict.CANNOT_REVERT,
    ],
  ])('refuses when %s', (_, over, conflict) => {
    expect(() => plan(over)).toThrow(expect.objectContaining({ conflict }));
  });
});

describe('decideRewoundFix', () => {
  const fix = {
    id: 'fix',
    state: FixState.PUBLISHED,
    reviewMode: FixReviewMode.DIRECT,
    authorId: 'admin',
    decidedById: 'admin',
    decidedAt: null,
  };

  it('reverts an own text without a reason', () => {
    expect(
      decideRewoundFix(fix, { isCancelled: true, actorId: 'admin', reason: NO_REASON }),
    ).toEqual({ id: 'fix', state: FixState.REVERTED, isOwn: true });
  });

  it('asks why a text of somebody else goes away', () => {
    const decide = (reason: Revert['reason']): ReturnType<typeof decideRewoundFix> =>
      decideRewoundFix(fix, { isCancelled: true, actorId: 'other', reason });

    expect(() => decide(NO_REASON)).toThrow(
      expect.objectContaining({ problem: FixTransitionProblem.REASON_REQUIRED }),
    );
    expect(decide({ code: FixReason.INACCURATE, note: null })).toEqual({
      id: 'fix',
      state: FixState.REVERTED,
      isOwn: false,
    });
  });

  it('publishes a returned text again without a reason', () => {
    expect(
      decideRewoundFix(
        { ...fix, state: FixState.REVERTED },
        { isCancelled: false, actorId: 'other', reason: NO_REASON },
      ),
    ).toEqual({ id: 'fix', state: FixState.PUBLISHED, isOwn: false });
  });
});
