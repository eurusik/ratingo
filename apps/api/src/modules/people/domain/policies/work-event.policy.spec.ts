import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { MovieStatus } from '@/common/enums/movie-status.enum';
import { addUtcDays, startOfUtcDay, utcDateFromDayId } from '@/common/utils/date.util';

import { CREDIT_GROUP } from '../constants/credit-group';
import { WORK_EVENT_KIND } from '../constants/work-event-kind';
import { type PersonCredit } from '../entities/person-credit';
import {
  personCreditArb,
  uniquePersonCreditsArb,
} from '../testing/person-credit-arbitraries.testing';
import { personCreditKeyOf } from '../utils/person-credit-key';

import { isNewWork } from './new-work.policy';
import { announcedEventsOf, isTitleImportCandidate, pickTitleImports } from './work-event.policy';

const NOW = addUtcDays(utcDateFromDayId('20261209'), 0.5);
const PERSON = { id: 'person-1', isAdult: false };

const daysFromToday = (days: number): string =>
  addUtcDays(startOfUtcDay(NOW), days).toISOString().slice(0, 10);

function credit(overrides: Partial<PersonCredit> = {}): PersonCredit {
  return {
    mediaType: MediaType.MOVIE,
    titleTmdbId: 1,
    creditGroups: [CREDIT_GROUP.DIRECTING],
    jobs: ['Director'],
    character: null,
    title: 'Future Film',
    originalTitle: null,
    posterPath: '/p.jpg',
    releaseDate: daysFromToday(60),
    episodeCount: null,
    billingOrder: null,
    genreIds: [18],
    voteCount: null,
    voteAverage: null,
    popularity: 5,
    knownForRank: null,
    isBaseline: false,
    ...overrides,
  };
}

const statusesOf = (entries: [PersonCredit, string | null][]): Map<string, string | null> =>
  new Map(entries.map(([item, status]) => [personCreditKeyOf(item), status]));

describe('announcedEventsOf', () => {
  it('announces a future credit with its snapshot and the catalog status', () => {
    const future = credit();

    const events = announcedEventsOf({
      person: PERSON,
      credits: [future],
      catalogStatuses: statusesOf([[future, MovieStatus.POST_PRODUCTION]]),
      now: NOW,
    });

    expect(events).toEqual([
      {
        personId: 'person-1',
        mediaType: MediaType.MOVIE,
        titleTmdbId: 1,
        kind: WORK_EVENT_KIND.ANNOUNCED,
        dedupeKey: '',
        creditGroups: [CREDIT_GROUP.DIRECTING],
        jobs: ['Director'],
        character: null,
        title: 'Future Film',
        posterPath: '/p.jpg',
        releaseDate: future.releaseDate,
        titleStatus: MovieStatus.POST_PRODUCTION,
        occurredAt: NOW,
      },
    ]);
  });

  it('announces a dated credit even when the title is not in the catalog yet', () => {
    const events = announcedEventsOf({
      person: PERSON,
      credits: [credit()],
      catalogStatuses: new Map(),
      now: NOW,
    });

    expect(events).toEqual([expect.objectContaining({ titleTmdbId: 1, titleStatus: null })]);
  });

  it('keeps an old credit silent', () => {
    const events = announcedEventsOf({
      person: PERSON,
      credits: [credit({ releaseDate: daysFromToday(-400) })],
      catalogStatuses: new Map(),
      now: NOW,
    });

    expect(events).toEqual([]);
  });

  it('waits for the import of an undated credit outside the catalog', () => {
    const events = announcedEventsOf({
      person: PERSON,
      credits: [credit({ releaseDate: null })],
      catalogStatuses: new Map(),
      now: NOW,
    });

    expect(events).toEqual([]);
  });

  it('announces an undated credit only when the catalog title is pre-release', () => {
    const planned = credit({ titleTmdbId: 1, releaseDate: null });
    const released = credit({ titleTmdbId: 2, releaseDate: null });

    const events = announcedEventsOf({
      person: PERSON,
      credits: [planned, released],
      catalogStatuses: statusesOf([
        [planned, MovieStatus.PLANNED],
        [released, MovieStatus.RELEASED],
      ]),
      now: NOW,
    });

    expect(events.map((event) => event.titleTmdbId)).toEqual([1]);
  });

  it('agrees with isNewWork for every credit it may decide now', () => {
    fc.assert(
      fc.property(
        uniquePersonCreditsArb(12),
        fc.boolean(),
        fc.option(fc.constantFrom<string>(...Object.values(MovieStatus)), { nil: null }),
        (credits, isAdult, status) => {
          const statuses = new Map(credits.map((item) => [personCreditKeyOf(item), status]));
          const events = announcedEventsOf({
            person: { id: 'p', isAdult },
            credits,
            catalogStatuses: statuses,
            now: NOW,
          });
          const expected = credits.filter((item) =>
            isNewWork({ credit: item, isAdult, catalogStatus: status, now: NOW }),
          );
          expect(events.map(personCreditKeyOf)).toEqual(expected.map(personCreditKeyOf));
        },
      ),
    );
  });

  it('never announces a baseline credit or an adult person', () => {
    fc.assert(
      fc.property(personCreditArb, fc.boolean(), (item, baseline) => {
        const events = announcedEventsOf({
          person: { id: 'p', isAdult: !baseline },
          credits: [{ ...item, isBaseline: baseline }],
          catalogStatuses: statusesOf([[item, MovieStatus.PLANNED]]),
          now: NOW,
        });
        expect(events).toEqual([]);
      }),
    );
  });
});

describe('isTitleImportCandidate', () => {
  it('treats an undated credit as possibly pre-release', () => {
    expect(isTitleImportCandidate(credit({ releaseDate: null }), false, NOW)).toBe(true);
  });

  it('skips old credits, adult people and talk-show appearances', () => {
    expect(isTitleImportCandidate(credit({ releaseDate: daysFromToday(-400) }), false, NOW)).toBe(
      false,
    );
    expect(isTitleImportCandidate(credit(), true, NOW)).toBe(false);
    expect(
      isTitleImportCandidate(
        credit({ creditGroups: [CREDIT_GROUP.ACTING], character: 'Self', releaseDate: null }),
        false,
        NOW,
      ),
    ).toBe(false);
  });
});

describe('pickTitleImports', () => {
  it('takes event titles first, then the most popular credits, up to the limit', () => {
    const picked = pickTitleImports(
      [{ mediaType: MediaType.SHOW, titleTmdbId: 9 }],
      [
        credit({ titleTmdbId: 1, popularity: 1 }),
        credit({ titleTmdbId: 2, popularity: null }),
        credit({ titleTmdbId: 3, popularity: 30 }),
      ],
      3,
    );

    expect(picked).toEqual([
      { mediaType: MediaType.SHOW, titleTmdbId: 9 },
      { mediaType: MediaType.MOVIE, titleTmdbId: 3 },
      { mediaType: MediaType.MOVIE, titleTmdbId: 1 },
    ]);
  });

  it('never returns more than the limit or the same title twice', () => {
    fc.assert(
      fc.property(
        uniquePersonCreditsArb(20),
        uniquePersonCreditsArb(20),
        fc.integer({ min: 0, max: 8 }),
        (events, credits, limit) => {
          const picked = pickTitleImports(events, credits, limit);
          const keys = picked.map(personCreditKeyOf);
          expect(picked.length).toBeLessThanOrEqual(limit);
          expect(new Set(keys).size).toBe(keys.length);
        },
      ),
    );
  });
});
