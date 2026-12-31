import { VideoSiteEnum, VideoTypeEnum } from '@/common/enums/video.enum';

import { MAX_SHOWN_TRAILERS, TrailerAction, TrailerStatus } from '../constants/trailer.constants';
import type { SourceVideo, TrailerValue } from '../entities/trailer.entity';
import { FixConflict, FixValueProblem } from '../errors/fix.errors';

import {
  findTrailer,
  followSource,
  planTrailerChange,
  requireRoomForReturned,
  toNewTrailerOverride,
  type TrailerChange,
} from './trailer-change.policy';
import type { TrailerSources } from './trailer-list.policy';
import { encodeTrailer } from './trailer-value.policy';

const TEXT = { name: 'Офіційний трейлер', language: 'uk' };
const ADD: TrailerChange = { action: TrailerAction.ADD, text: TEXT };
const EDIT: TrailerChange = { action: TrailerAction.EDIT, text: TEXT };
const HIDE: TrailerChange = { action: TrailerAction.HIDE };
const SHOW: TrailerChange = { action: TrailerAction.SHOW };

const video = (key: string): SourceVideo => ({
  key,
  name: `Trailer ${key}`,
  site: VideoSiteEnum.YOUTUBE,
  type: VideoTypeEnum.TRAILER,
  official: true,
  language: 'en',
});
const fromSource = (key: string): TrailerValue => ({
  isAdded: false,
  isHidden: false,
  name: `Trailer ${key}`,
  language: 'en',
});
const added: TrailerValue = { ...TEXT, isAdded: true, isHidden: false };

function title(source: string[], edits: Record<string, TrailerValue> = {}): TrailerSources {
  return {
    source: source.map(video),
    edits: new Map(Object.entries(edits)),
    originalLanguage: 'en',
  };
}

const full = Array.from({ length: MAX_SHOWN_TRAILERS }, (_, index) => `full${index}`);
const refusedWith = (problem: string): Error => expect.objectContaining({ problem }) as Error;

describe('planTrailerChange', () => {
  it('adds, edits, hides and shows', () => {
    expect(planTrailerChange(title([]), 'new', ADD)).toEqual(added);
    expect(planTrailerChange(title(['a']), 'a', EDIT)).toEqual({ ...fromSource('a'), ...TEXT });
    expect(planTrailerChange(title(['a']), 'a', HIDE)).toEqual({
      ...fromSource('a'),
      isHidden: true,
    });
    const hidden = { ...added, isHidden: true };
    expect(planTrailerChange(title([], { x: hidden }), 'x', SHOW)).toEqual(added);
  });

  it('changes nothing when the trailer is like that already', () => {
    const hidden = { ...added, isHidden: true };
    expect(planTrailerChange(title([], { x: added }), 'x', EDIT)).toBeNull();
    expect(planTrailerChange(title([], { x: added }), 'x', SHOW)).toBeNull();
    expect(planTrailerChange(title([], { x: hidden }), 'x', HIDE)).toBeNull();
  });

  it.each<[string, TrailerSources, string, TrailerChange, string]>([
    ['adding a shown one', title(['a']), 'a', ADD, FixValueProblem.TRAILER_EXISTS],
    [
      'adding a hidden one',
      title(['a'], { a: { ...fromSource('a'), isHidden: true } }),
      'a',
      ADD,
      FixValueProblem.TRAILER_HIDDEN,
    ],
    [
      'editing a hidden one',
      title(['a'], { a: { ...fromSource('a'), isHidden: true } }),
      'a',
      EDIT,
      FixValueProblem.TRAILER_HIDDEN,
    ],
    ['editing an unknown one', title([]), 'x', EDIT, FixValueProblem.TRAILER_UNKNOWN],
    ['hiding an unknown one', title([]), 'x', HIDE, FixValueProblem.TRAILER_UNKNOWN],
    [
      'showing one that the source has dropped',
      title([], { a: { ...fromSource('a'), isHidden: true } }),
      'a',
      SHOW,
      FixValueProblem.TRAILER_UNKNOWN,
    ],
    ['adding one more to a full list', title(full), 'x', ADD, FixValueProblem.TRAILER_LIMIT],
    [
      'showing one more in a full list',
      title(full, { x: { ...added, isHidden: true } }),
      'x',
      SHOW,
      FixValueProblem.TRAILER_LIMIT,
    ],
  ])('refuses %s', (_, sources, key, change, problem) => {
    expect(() => planTrailerChange(sources, key, change)).toThrow(refusedWith(problem));
  });

  it('edits and hides in a full list', () => {
    expect(planTrailerChange(title(full), 'full0', EDIT)).toMatchObject(TEXT);
    expect(planTrailerChange(title(full), 'full0', HIDE)).toMatchObject({ isHidden: true });
  });
});

describe('findTrailer', () => {
  it('can add again what the source has dropped together with our edit', () => {
    const dropped = title([], { a: { ...fromSource('a'), ...TEXT } });

    expect(findTrailer(dropped, 'a')).toEqual({ status: TrailerStatus.NEW, value: null });
    expect(planTrailerChange(dropped, 'a', ADD)).toEqual(added);
  });
});

describe('requireRoomForReturned', () => {
  const hidden = title(full, { x: { ...added, isHidden: true } });
  const returned = title(full, { x: added });

  it('does not let a revert return a trailer to a full list', () => {
    expect(() => requireRoomForReturned(hidden, returned, 'x')).toThrow(
      expect.objectContaining({
        conflict: FixConflict.CANNOT_REVERT,
        problem: FixValueProblem.TRAILER_LIMIT,
      }),
    );
  });

  it('lets it hide one or change the name of a shown one', () => {
    expect(() => requireRoomForReturned(returned, hidden, 'x')).not.toThrow();
    expect(() => requireRoomForReturned(returned, returned, 'x')).not.toThrow();
  });
});

describe('followSource', () => {
  const row = toNewTrailerOverride({ id: 'row', mediaItemId: 'media', key: 'a' });

  it('remembers what the source says now', () => {
    expect(followSource(row, [video('a')]).sourceValue).toBe(encodeTrailer(fromSource('a')));
  });

  it('keeps the last known value of a dropped trailer', () => {
    const known = { ...row, sourceValue: encodeTrailer(fromSource('a')) };
    expect(followSource(known, [video('b')])).toEqual(known);
  });
});
