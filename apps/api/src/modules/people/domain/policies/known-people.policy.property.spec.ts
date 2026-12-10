import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { KNOWN_TITLES_PER_PERSON } from '../constants/known-people.constants';
import { type KnownTitleMatch } from '../entities/known-people';

import { pickKnownPeople } from './known-people.policy';

const MEDIA_ITEM_IDS = ['a', 'b', 'c', 'd', 'e', 'f'];

const libraryTitleArb = fc.record({
  posterPath: fc.option(fc.constantFrom('/p1.jpg', '/p2.jpg'), { nil: null }),
  activityDay: fc.integer({ min: 1, max: 5 }),
});

const libraryArb = fc.tuple(...MEDIA_ITEM_IDS.map(() => libraryTitleArb));

const matchesArb: fc.Arbitrary<KnownTitleMatch[]> = libraryArb.chain((library) =>
  fc.array(
    fc
      .record({
        personTmdbId: fc.integer({ min: 1, max: 4 }),
        inCast: fc.boolean(),
        inCrew: fc.boolean(),
        titleIndex: fc.integer({ min: 0, max: MEDIA_ITEM_IDS.length - 1 }),
      })
      .map(({ titleIndex, ...fields }) => {
        const mediaItemId = MEDIA_ITEM_IDS[titleIndex];
        const { posterPath, activityDay } = library[titleIndex];
        return {
          ...fields,
          mediaItemId,
          type: titleIndex < 3 ? MediaType.MOVIE : MediaType.SHOW,
          slug: `slug-${mediaItemId}`,
          title: `Title ${mediaItemId}`,
          posterPath,
          activityAt: utcDateFromDayId(`2026010${activityDay}`),
        };
      }),
    { maxLength: 30 },
  ),
);

function activityOf(matches: KnownTitleMatch[], personTmdbId: number, mediaItemId: string): number {
  return Math.max(
    ...matches
      .filter((m) => m.personTmdbId === personTmdbId && m.mediaItemId === mediaItemId)
      .map((m) => m.activityAt.getTime()),
  );
}

describe('pickKnownPeople - properties', () => {
  it('keeps at most two distinct titles per person, each with a poster', () => {
    fc.assert(
      fc.property(matchesArb, (matches) =>
        pickKnownPeople(matches).every(
          (person) =>
            person.titles.length >= 1 &&
            person.titles.length <= KNOWN_TITLES_PER_PERSON &&
            person.titles.every((title) => title.posterPath.length > 0) &&
            new Set(person.titles.map((title) => title.mediaItemId)).size === person.titles.length,
        ),
      ),
    );
  });

  it('lists a person exactly when one of their matches has a poster', () => {
    fc.assert(
      fc.property(matchesArb, (matches) => {
        const expected = [
          ...new Set(matches.filter((m) => m.posterPath !== null).map((m) => m.personTmdbId)),
        ].sort((a, b) => a - b);
        return (
          JSON.stringify(pickKnownPeople(matches).map((p) => p.personTmdbId)) ===
          JSON.stringify(expected)
        );
      }),
    );
  });

  it('picks the most recent titles first', () => {
    fc.assert(
      fc.property(matchesArb, (matches) =>
        pickKnownPeople(matches).every((person) => {
          const withPoster = matches.filter(
            (m) => m.personTmdbId === person.personTmdbId && m.posterPath !== null,
          );
          const picked = person.titles.map((t) =>
            activityOf(withPoster, person.personTmdbId, t.mediaItemId),
          );
          const isSorted = picked.every((time, i) => i === 0 || picked[i - 1] >= time);
          const pickedIds = new Set(person.titles.map((t) => t.mediaItemId));
          const oldestPicked = Math.min(...picked);
          const skippedNewer = withPoster.some(
            (m) => !pickedIds.has(m.mediaItemId) && m.activityAt.getTime() > oldestPicked,
          );
          return isSorted && !skippedNewer;
        }),
      ),
    );
  });

  it('marks cast and crew when any match of the person carries them', () => {
    fc.assert(
      fc.property(matchesArb, (matches) =>
        pickKnownPeople(matches).every((person) => {
          const own = matches.filter((m) => m.personTmdbId === person.personTmdbId);
          return (
            person.inCast === own.some((m) => m.inCast) &&
            person.inCrew === own.some((m) => m.inCrew)
          );
        }),
      ),
    );
  });

  it('does not depend on the order of the matches', () => {
    fc.assert(
      fc.property(
        matchesArb.chain((matches) =>
          fc.tuple(
            fc.constant(matches),
            fc.shuffledSubarray(matches, { minLength: matches.length }),
          ),
        ),
        ([matches, shuffled]) =>
          JSON.stringify(pickKnownPeople(matches)) === JSON.stringify(pickKnownPeople(shuffled)),
      ),
    );
  });

  it('ignores matches without a poster', () => {
    fc.assert(
      fc.property(matchesArb, (matches) => {
        const withPoster = matches.filter((m) => m.posterPath !== null);
        return (
          JSON.stringify(pickKnownPeople(matches).map((p) => p.titles)) ===
          JSON.stringify(pickKnownPeople(withPoster).map((p) => p.titles))
        );
      }),
    );
  });
});
