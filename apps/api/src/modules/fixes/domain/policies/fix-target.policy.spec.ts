import { FixEntityKind, FixField } from '../constants/fix.constants';
import { FixValueProblem } from '../errors/fix.errors';

import { listFieldsOf, toFixTarget } from './fix-target.policy';

const address = { seasonNumber: 1, episodeNumber: 4 };
const anchor = { originalTitle: 'Honeydew', titleIsUnique: true, airDay: null, seasonSize: 8 };
const movie = { mediaItemId: 'media', address: null };
const episode = { mediaItemId: 'media', address };

describe('listFieldsOf', () => {
  it('offers fields of the title or of the episode, never both', () => {
    expect(listFieldsOf(movie)).toEqual([
      FixField.MEDIA_TITLE,
      FixField.MEDIA_ORIGINAL_TITLE,
      FixField.MEDIA_ENGLISH_TITLE,
      FixField.MEDIA_OVERVIEW,
      FixField.MEDIA_POSTER,
      FixField.MEDIA_BACKDROP,
      FixField.MEDIA_MOBILE_BACKDROP,
      FixField.MEDIA_TAGLINE,
      FixField.MEDIA_RELEASE_DATE,
      FixField.MEDIA_THEATRICAL_RELEASE_DATE,
      FixField.MEDIA_DIGITAL_RELEASE_DATE,
      FixField.MEDIA_RUNTIME,
      FixField.MEDIA_AGE_RATING,
    ]);
    expect(listFieldsOf(episode)).toEqual([FixField.EPISODE_TITLE, FixField.EPISODE_OVERVIEW]);
  });
});

describe('toFixTarget', () => {
  it('keeps the address and the anchor only for an episode', () => {
    expect(toFixTarget(episode, FixField.EPISODE_TITLE, { id: 'new', anchor })).toEqual({
      id: 'new',
      mediaItemId: 'media',
      entityKind: FixEntityKind.EPISODE,
      field: FixField.EPISODE_TITLE,
      address,
      anchor,
    });
    expect(toFixTarget(movie, FixField.MEDIA_TITLE, { id: 'new', anchor: null })).toMatchObject({
      entityKind: FixEntityKind.MEDIA,
      address: null,
      anchor: null,
    });
  });

  it.each([
    ['an episode field of a title', movie, FixField.EPISODE_TITLE],
    ['a title field of an episode', episode, FixField.MEDIA_TITLE],
    ['a poster of an episode', episode, FixField.MEDIA_POSTER],
    ['a still, which has its own request', movie, FixField.MEDIA_STILLS],
  ])('refuses %s', (_, place, field) => {
    expect(() => toFixTarget(place, field, { id: 'new', anchor })).toThrow(
      expect.objectContaining({ problem: FixValueProblem.WRONG_PLACE }),
    );
  });
});
