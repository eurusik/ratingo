import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { FixField, FixReason, FixReviewMode } from '../constants/fix.constants';
import { OverrideState, RevisionOrigin } from '../constants/override.constants';
import { TrailerChangeKind } from '../constants/trailer.constants';
import type {
  LoggedChange,
  OverrideHistory,
} from '../repositories/revision-log.repository.interface';

import { describeRevision } from './revision-details.policy';

function change(seq: number, over: Partial<LoggedChange> = {}): LoggedChange {
  const { origin = RevisionOrigin.DIRECT } = over;
  return {
    seq,
    origin,
    restoresBeforeSeq: null,
    fix: { reviewMode: FixReviewMode.DIRECT, authorId: 'admin' },
    record: {
      id: `revision-${seq}`,
      seq,
      origin,
      field: FixField.MEDIA_OVERVIEW,
      address: null,
      title: { id: 'media', type: MediaType.SHOW, slug: 'show', title: 'Шоу', posterPath: null },
      textBefore: null,
      pictureBefore: null,
      isBeforeOurs: false,
      textAfter: `Текст ${seq}`,
      pictureAfter: null,
      isAfterOurs: true,
      trailer: null,
      still: null,
      actor: null,
      reason: null,
      isReverted: false,
      createdAt: utcDateFromDayId('20261228'),
    },
    ...over,
  };
}

function history(...changes: LoggedChange[]): OverrideHistory {
  return {
    state: OverrideState.ACTIVE,
    headSeq: changes.length,
    sourcePicture: null,
    sourceTrailer: null,
    changes,
  };
}

describe('describeRevision', () => {
  it('shows the picture that a revert returns and the reasons for a picture', () => {
    const picture = { path: '/ours.jpg', language: 'uk' };
    const sourcePicture = { path: '/source.jpg', language: null };
    const first = change(1);
    const second = change(2);
    first.record = { ...first.record, field: FixField.MEDIA_POSTER, pictureAfter: picture };
    second.record = {
      ...second.record,
      field: FixField.MEDIA_POSTER,
      pictureBefore: picture,
      isBeforeOurs: true,
    };
    const posters = { ...history(first, second), sourcePicture };

    expect(describeRevision(posters, 'revision-1', 'admin')).toMatchObject({
      restoredPicture: sourcePicture,
      allowedReasons: expect.arrayContaining([FixReason.WATERMARK_OR_FANMADE]),
    });
    expect(describeRevision(posters, 'revision-2', 'admin')).toMatchObject({
      restoredPicture: picture,
    });
    expect(describeRevision(history(change(1)), 'revision-1', 'admin')).toMatchObject({
      restoredPicture: null,
      allowedReasons: expect.not.arrayContaining([FixReason.WATERMARK_OR_FANMADE]),
    });
  });

  it('shows the trailer that a revert returns', () => {
    const ours = { name: 'Офіційний трейлер', language: 'uk', isHidden: false };
    const sourceTrailer = { name: 'Official Trailer', language: 'en', isHidden: false };
    const toTrailerChange = (seq: number, isBeforeOurs: boolean): LoggedChange => {
      const logged = change(seq);
      const trailer = {
        key: 'dQw4w9WgXcQ',
        kind: TrailerChangeKind.EDITED,
        before: isBeforeOurs ? ours : sourceTrailer,
        after: ours,
      };
      const field = FixField.MEDIA_VIDEOS;
      return { ...logged, record: { ...logged.record, field, isBeforeOurs, trailer } };
    };
    const log = history(toTrailerChange(1, false), toTrailerChange(2, true));

    expect(describeRevision({ ...log, sourceTrailer }, 'revision-1', 'admin')).toMatchObject({
      restoredTrailer: sourceTrailer,
      restoredPicture: null,
      allowedReasons: expect.arrayContaining([FixReason.NOT_OFFICIAL, FixReason.VIDEO_BROKEN]),
    });
    expect(describeRevision(log, 'revision-1', 'admin')?.restoredTrailer).toBeNull();
    expect(describeRevision(log, 'revision-2', 'admin')?.restoredTrailer).toEqual(ours);
  });

  it('lists newer texts that go away with this one', () => {
    const details = describeRevision(
      history(change(1), change(2), change(3)),
      'revision-2',
      'admin',
    );

    expect(details).toMatchObject({ headSeq: 3, canRevert: true, needsReason: false });
    expect(details?.revision.id).toBe('revision-2');
    expect(details?.laterChanges.map(({ id }) => id)).toEqual(['revision-3']);
  });

  it('counts a newer revert as a step, not as a text', () => {
    const revert = change(3, { origin: RevisionOrigin.REVERT, restoresBeforeSeq: 2, fix: null });

    expect(
      describeRevision(history(change(1), change(2), revert), 'revision-1', 'admin')?.laterChanges,
    ).toEqual([]);
  });

  it('needs a reason as soon as one of the texts belongs to somebody else', () => {
    const foreign = change(2, { fix: { reviewMode: FixReviewMode.DIRECT, authorId: 'other' } });
    const deleted = change(2, { fix: { reviewMode: FixReviewMode.DIRECT, authorId: null } });

    expect(describeRevision(history(change(1), foreign), 'revision-1', 'admin')?.needsReason).toBe(
      true,
    );
    expect(describeRevision(history(change(1), deleted), 'revision-1', 'admin')?.needsReason).toBe(
      true,
    );
    expect(describeRevision(history(foreign, change(2)), 'revision-2', 'admin')?.needsReason).toBe(
      false,
    );
  });

  it('does not offer to revert what is put aside for good, moved by the site or reverted', () => {
    const archived = { ...history(change(1)), state: OverrideState.ARCHIVED };
    const moved = history(change(1), change(2, { origin: RevisionOrigin.RELOCATE, fix: null }));
    const reverted = history(
      change(1),
      change(2, { origin: RevisionOrigin.REVERT, restoresBeforeSeq: 1, fix: null }),
    );

    expect(describeRevision(archived, 'revision-1', 'admin')?.canRevert).toBe(false);
    expect(describeRevision(moved, 'revision-2', 'admin')?.canRevert).toBe(false);
    expect(describeRevision(reverted, 'revision-1', 'admin')?.canRevert).toBe(false);
  });

  it('knows nothing about a change of another text', () => {
    expect(describeRevision(history(change(1)), 'revision-7', 'admin')).toBeNull();
  });
});
