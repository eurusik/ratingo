import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { MovieStatus } from '@/common/enums/movie-status.enum';
import { ShowStatus } from '@/common/enums/show-status.enum';
import { addUtcDays, startOfUtcDay, utcDateFromDayId } from '@/common/utils/date.util';
import { PERSON_WORK_NOTIFY_WINDOW_DAYS } from '@/modules/shared/contracts';

import { CATALOG_PRESENCE, type CatalogPresence } from '../constants/catalog-presence';
import { CREDIT_GROUP } from '../constants/credit-group';
import { WORK_EVENT_KIND } from '../constants/work-event-kind';
import { type PersonCredit } from '../entities/person-credit';
import {
  type ImportableCredit,
  type NotifiableTitle,
  type TitleCatalogFacts,
} from '../entities/person-work-event';
import {
  personCreditArb,
  uniquePersonCreditsArb,
} from '../testing/person-credit-arbitraries.testing';
import { personCreditKeyOf } from '../utils/person-credit-key';

import { isNewWork } from './new-work.policy';
import {
  announcedEventsOf,
  isTitleImportCandidate,
  notifyWindowStart,
  pickTitleImports,
} from './work-event.policy';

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

const catalogOf = (
  statuses: Map<string, string | null> = new Map(),
  nextAirings: Map<string, string> = new Map(),
): TitleCatalogFacts => ({ statuses, nextAirings });

const presenceArb = fc.constantFrom<CatalogPresence>(...Object.values(CATALOG_PRESENCE));
const MINUTES_PER_DAY = 24 * 60;
const instantArb = fc
  .integer({ min: 0, max: 60 * MINUTES_PER_DAY })
  .map((minutes) => addUtcDays(NOW, -minutes / MINUTES_PER_DAY));

const eventTitleOf = (
  titleTmdbId: number,
  lastOccurredAt: Date,
  catalogPresence: CatalogPresence = CATALOG_PRESENCE.ABSENT,
): NotifiableTitle => ({
  mediaType: MediaType.SHOW,
  titleTmdbId,
  catalogPresence,
  lastOccurredAt,
});

const openCreditOf = (
  item: PersonCredit,
  firstSeenAt: Date,
  catalogPresence: CatalogPresence = CATALOG_PRESENCE.ABSENT,
): ImportableCredit => ({ credit: item, firstSeenAt, catalogPresence });

describe('announcedEventsOf', () => {
  it('announces a future credit with its snapshot and the catalog status', () => {
    const future = credit();

    const events = announcedEventsOf({
      person: PERSON,
      credits: [future],
      catalog: catalogOf(statusesOf([[future, MovieStatus.POST_PRODUCTION]])),
      now: NOW,
      occurredAt: NOW,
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
      catalog: catalogOf(),
      now: NOW,
      occurredAt: NOW,
    });

    expect(events).toEqual([expect.objectContaining({ titleTmdbId: 1, titleStatus: null })]);
  });

  it('keeps an old credit silent', () => {
    const events = announcedEventsOf({
      person: PERSON,
      credits: [credit({ releaseDate: daysFromToday(-400) })],
      catalog: catalogOf(),
      now: NOW,
      occurredAt: NOW,
    });

    expect(events).toEqual([]);
  });

  it('waits for the import of an undated credit outside the catalog', () => {
    const events = announcedEventsOf({
      person: PERSON,
      credits: [credit({ releaseDate: null })],
      catalog: catalogOf(),
      now: NOW,
      occurredAt: NOW,
    });

    expect(events).toEqual([]);
  });

  it('announces an undated credit only when the catalog title is pre-release', () => {
    const planned = credit({ titleTmdbId: 1, releaseDate: null });
    const released = credit({ titleTmdbId: 2, releaseDate: null });

    const events = announcedEventsOf({
      person: PERSON,
      credits: [planned, released],
      catalog: catalogOf(
        statusesOf([
          [planned, MovieStatus.PLANNED],
          [released, MovieStatus.RELEASED],
        ]),
      ),
      now: NOW,
      occurredAt: NOW,
    });

    expect(events.map((event) => event.titleTmdbId)).toEqual([1]);
  });

  it('announces a new regular of a running show, dated by its coming season', () => {
    const regular = credit({
      mediaType: MediaType.SHOW,
      creditGroups: [CREDIT_GROUP.ACTING],
      character: 'Detective',
      releaseDate: '2015-04-12',
      episodeCount: 8,
    });
    const seenAt = addUtcDays(NOW, -2);

    const events = announcedEventsOf({
      person: PERSON,
      credits: [regular],
      catalog: catalogOf(
        statusesOf([[regular, ShowStatus.RETURNING_SERIES]]),
        new Map([[personCreditKeyOf(regular), daysFromToday(40)]]),
      ),
      now: NOW,
      occurredAt: seenAt,
    });

    expect(events).toEqual([
      expect.objectContaining({
        mediaType: MediaType.SHOW,
        releaseDate: daysFromToday(40),
        titleStatus: ShowStatus.RETURNING_SERIES,
        occurredAt: seenAt,
      }),
    ]);
  });

  it('keeps a running show silent when nothing is announced', () => {
    const regular = credit({ mediaType: MediaType.SHOW, releaseDate: '2015-04-12' });

    const events = announcedEventsOf({
      person: PERSON,
      credits: [regular],
      catalog: catalogOf(statusesOf([[regular, ShowStatus.RETURNING_SERIES]])),
      now: NOW,
      occurredAt: NOW,
    });

    expect(events).toEqual([]);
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
            catalog: catalogOf(statuses),
            now: NOW,
            occurredAt: NOW,
          });
          const expected = credits.filter((item) =>
            isNewWork({ credit: item, isAdult, catalogStatus: status, nextAiring: null, now: NOW }),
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
          catalog: catalogOf(
            statusesOf([[item, MovieStatus.PLANNED]]),
            new Map([[personCreditKeyOf(item), daysFromToday(3)]]),
          ),
          now: NOW,
          occurredAt: NOW,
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

  it('treats an old show as possibly having a season coming, but not an old film', () => {
    expect(
      isTitleImportCandidate(
        credit({ mediaType: MediaType.SHOW, releaseDate: daysFromToday(-400) }),
        false,
        NOW,
      ),
    ).toBe(true);
    expect(isTitleImportCandidate(credit({ releaseDate: daysFromToday(-400) }), false, NOW)).toBe(
      false,
    );
  });

  it('skips old credits, adult people and talk-show appearances', () => {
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
  it('takes event titles newest first, then the newest credits, up to the limit', () => {
    const older = addUtcDays(NOW, -3);
    const newer = addUtcDays(NOW, -1);

    const picked = pickTitleImports(
      [eventTitleOf(8, older), eventTitleOf(9, newer)],
      [
        openCreditOf(credit({ titleTmdbId: 1, popularity: 50 }), older),
        openCreditOf(credit({ titleTmdbId: 2, popularity: 1 }), newer),
        openCreditOf(credit({ titleTmdbId: 3, popularity: 30 }), newer),
      ],
      4,
    );

    expect(picked).toEqual([
      { mediaType: MediaType.SHOW, titleTmdbId: 9 },
      { mediaType: MediaType.SHOW, titleTmdbId: 8 },
      { mediaType: MediaType.MOVIE, titleTmdbId: 3 },
      { mediaType: MediaType.MOVIE, titleTmdbId: 2 },
    ]);
  });

  it('skips titles the catalog holds, ready or not', () => {
    const picked = pickTitleImports(
      [
        eventTitleOf(7, NOW, CATALOG_PRESENCE.UNAVAILABLE),
        eventTitleOf(8, NOW, CATALOG_PRESENCE.READY),
      ],
      [
        openCreditOf(credit({ titleTmdbId: 1 }), NOW, CATALOG_PRESENCE.UNAVAILABLE),
        openCreditOf(credit({ titleTmdbId: 2 }), addUtcDays(NOW, -20)),
      ],
      5,
    );

    expect(picked).toEqual([{ mediaType: MediaType.MOVIE, titleTmdbId: 2 }]);
  });

  it('never returns more than the limit, the same title twice or a title the catalog holds', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(personCreditArb, instantArb, presenceArb), { maxLength: 20 }),
        fc.array(fc.tuple(personCreditArb, instantArb, presenceArb), { maxLength: 20 }),
        fc.integer({ min: 0, max: 8 }),
        (eventRows, creditRows, limit) => {
          const events = eventRows.map(([item, at, presence]) => ({
            mediaType: item.mediaType,
            titleTmdbId: item.titleTmdbId,
            catalogPresence: presence,
            lastOccurredAt: at,
          }));
          const credits = creditRows.map(([item, at, presence]) =>
            openCreditOf(item, at, presence),
          );
          const outsideCatalog = new Set(
            [
              ...events,
              ...credits.map(({ credit: item, catalogPresence }) => ({ ...item, catalogPresence })),
            ]
              .filter((row) => row.catalogPresence === CATALOG_PRESENCE.ABSENT)
              .map(personCreditKeyOf),
          );

          const keys = pickTitleImports(events, credits, limit).map(personCreditKeyOf);

          expect(keys.length).toBeLessThanOrEqual(limit);
          expect(new Set(keys).size).toBe(keys.length);
          for (const key of keys) {
            expect(outsideCatalog.has(key)).toBe(true);
          }
        },
      ),
    );
  });

  it('puts every newer outside-catalog event title before an older one', () => {
    fc.assert(
      fc.property(
        uniquePersonCreditsArb(12),
        fc.array(instantArb, { minLength: 12, maxLength: 12 }),
        (titles, instants) => {
          const events = titles.map((item, index) =>
            eventTitleOf(item.titleTmdbId, instants[index]),
          );
          const latestByKey = new Map<string, number>();
          for (const event of events) {
            const key = personCreditKeyOf(event);
            latestByKey.set(
              key,
              Math.max(latestByKey.get(key) ?? 0, event.lastOccurredAt.getTime()),
            );
          }

          const picked = pickTitleImports(events, [], events.length);
          const order = picked.map((title) => latestByKey.get(personCreditKeyOf(title)) ?? 0);

          expect(order).toEqual([...order].sort((a, b) => b - a));
        },
      ),
    );
  });
});

describe('notifyWindowStart', () => {
  it('opens the notify window the shared number of days before now', () => {
    expect(notifyWindowStart(NOW)).toEqual(addUtcDays(NOW, -PERSON_WORK_NOTIFY_WINDOW_DAYS));
  });
});
