import { TrailerChangeKind } from '../constants/trailer.constants';
import type { RevisionTrailer, TrailerValue } from '../entities/trailer.entity';

import { describeTrailerRevision } from './revision-trailer.policy';
import { encodeTrailer } from './trailer-value.policy';

const SOURCE = { isAdded: false, isHidden: false, name: 'Official Trailer', language: 'en' };
const RENAMED = { ...SOURCE, name: 'Офіційний трейлер' };
const ADDED = { ...RENAMED, isAdded: true };

function describeStep(
  before: TrailerValue | null,
  after: TrailerValue | null,
  source: TrailerValue | null = SOURCE,
): RevisionTrailer {
  return describeTrailerRevision({
    itemKey: 'youtube:dQw4w9WgXcQ',
    valueBefore: before && encodeTrailer(before),
    valueAfter: after && encodeTrailer(after),
    sourceValue: source && encodeTrailer(source),
  });
}

describe('describeTrailerRevision', () => {
  it.each<[string, TrailerValue | null, TrailerValue]>([
    [TrailerChangeKind.ADDED, null, ADDED],
    [TrailerChangeKind.ADDED, SOURCE, ADDED],
    [TrailerChangeKind.EDITED, SOURCE, RENAMED],
    [TrailerChangeKind.HIDDEN, SOURCE, { ...SOURCE, isHidden: true }],
    [TrailerChangeKind.SHOWN, { ...ADDED, isHidden: true }, ADDED],
  ])('says %s', (kind, before, after) => {
    expect(describeStep(before, after)).toMatchObject({ key: 'dQw4w9WgXcQ', kind });
  });

  it('shows what the source has after a return, or nothing', () => {
    expect(describeStep(RENAMED, null)).toEqual({
      key: 'dQw4w9WgXcQ',
      kind: TrailerChangeKind.RETURNED,
      before: { name: 'Офіційний трейлер', language: 'en', isHidden: false },
      after: { name: 'Official Trailer', language: 'en', isHidden: false },
    });
    expect(describeStep(ADDED, null, null).after).toBeNull();
  });
});
