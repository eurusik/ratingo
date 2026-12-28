import { utcDateFromDayId } from '@/common/utils/date.util';

import { FixEntityKind, FixField } from '../constants/fix.constants';
import {
  AnchorVerdict,
  DetachReason,
  OverrideState,
  RevisionOrigin,
  ValueOrigin,
} from '../constants/override.constants';
import type { EpisodeTextOverride } from '../entities/stored-override.entity';

import { planPublication, type Publication } from './publication.policy';

const NOW = utcDateFromDayId('20261228');
const PLACE = {
  mediaItemId: 'media',
  entityKind: FixEntityKind.EPISODE,
  field: FixField.EPISODE_OVERVIEW,
  address: { seasonNumber: 1, episodeNumber: 4 },
  anchor: { originalTitle: 'Honeydew', titleIsUnique: true, airDay: '2026-01-04', seasonSize: 8 },
} as const;

const existing: EpisodeTextOverride = {
  ...PLACE,
  id: 'existing',
  state: OverrideState.ACTIVE,
  value: 'Наше',
  sourceValue: 'Source',
  sourceChangedAt: NOW,
  detachedAt: null,
  detachedReason: null,
  headSeq: 2,
};
const released: EpisodeTextOverride = { ...existing, state: OverrideState.RELEASED, value: null };

function plan(over: Partial<Publication>): ReturnType<typeof planPublication> {
  return planPublication({
    target: { ...PLACE, id: 'new' },
    current: null,
    currentVerdict: AnchorVerdict.MATCH,
    storedText: 'Source',
    value: 'Нове',
    actorId: 'admin',
    fixId: 'fix',
    now: NOW,
    ...over,
  });
}

describe('planPublication', () => {
  it('starts a new row with what the source shows', () => {
    expect(plan({})).toMatchObject({
      displaced: null,
      text: 'Нове',
      published: {
        id: 'new',
        state: OverrideState.ACTIVE,
        value: 'Нове',
        sourceValue: 'Source',
        headSeq: 1,
      },
      revisions: [
        {
          overrideId: 'new',
          seq: 1,
          valueBefore: 'Source',
          beforeOrigin: ValueOrigin.SOURCE,
          valueAfter: 'Нове',
          origin: RevisionOrigin.DIRECT,
          actorId: 'admin',
        },
      ],
    });
  });

  it('replaces our text, keeps the source text and closes the question about it', () => {
    expect(plan({ current: existing, storedText: 'Наше' })).toMatchObject({
      text: 'Нове',
      published: { id: 'existing', sourceValue: 'Source', sourceChangedAt: null, headSeq: 3 },
      revisions: [{ seq: 3, valueBefore: 'Наше', beforeOrigin: ValueOrigin.OVERRIDE }],
    });
  });

  it('takes a text written past the guard as the source one', () => {
    expect(plan({ current: existing, storedText: 'Written around' })).toMatchObject({
      published: { sourceValue: 'Written around' },
      revisions: [{ valueBefore: 'Наше', beforeOrigin: ValueOrigin.OVERRIDE }],
    });
  });

  it('returns to the source', () => {
    expect(plan({ current: existing, storedText: 'Наше', value: null })).toMatchObject({
      text: 'Source',
      published: { state: OverrideState.RELEASED, value: null, headSeq: 3 },
      revisions: [{ valueAfter: null }],
    });
  });

  it('publishes again after a return, on the same row', () => {
    expect(plan({ current: released })).toMatchObject({
      published: { id: 'existing', state: OverrideState.ACTIVE, headSeq: 3 },
      revisions: [{ valueBefore: 'Source', beforeOrigin: ValueOrigin.SOURCE }],
    });
  });

  it.each([
    ['our text again', { current: existing, storedText: 'Наше', value: 'Наше' }],
    ['the text the source already shows', { value: 'Source' }],
    ['a return where nothing is ours', { value: null }],
    ['a second return', { current: released, value: null }],
  ])('changes nothing for %s', (_, over) => {
    expect(plan(over)).toBeNull();
  });

  it('puts our text back when it is sent again after something wrote over it', () => {
    expect(plan({ current: existing, storedText: 'Other', value: 'Наше' })).toMatchObject({
      text: 'Наше',
      published: { id: 'existing', sourceValue: 'Other' },
    });
  });

  describe('when the row belongs to another episode', () => {
    const currentVerdict = AnchorVerdict.MISMATCH;

    it('hides its text and starts a new row', () => {
      expect(plan({ current: existing, currentVerdict, storedText: 'Special' })).toMatchObject({
        displaced: {
          id: 'existing',
          state: OverrideState.DETACHED,
          value: 'Наше',
          detachedReason: DetachReason.ANCHOR_MISMATCH,
          detachedAt: NOW,
          headSeq: 3,
        },
        published: { id: 'new', headSeq: 1, sourceValue: 'Special' },
        revisions: [
          { overrideId: 'existing', origin: RevisionOrigin.DETACH, actorId: null },
          { overrideId: 'new', origin: RevisionOrigin.DIRECT },
        ],
      });
    });

    it('does not take the text of that episode for the source text of this one', () => {
      expect(plan({ current: existing, currentVerdict, storedText: 'Наше' })).toMatchObject({
        published: { sourceValue: null },
      });
      expect(plan({ current: existing, currentVerdict, storedText: 'Source' })).toMatchObject({
        published: { sourceValue: null },
      });
    });

    it('takes our text off even when the person only returns to the source', () => {
      expect(
        plan({ current: existing, currentVerdict, storedText: 'Наше', value: null }),
      ).toMatchObject({
        displaced: { state: OverrideState.DETACHED },
        published: null,
        text: null,
      });
    });

    it('archives a row without our text', () => {
      expect(plan({ current: released, currentVerdict })).toMatchObject({
        displaced: { id: 'existing', state: OverrideState.ARCHIVED },
        published: { id: 'new' },
        revisions: [{ overrideId: 'new' }],
      });
    });
  });
});
