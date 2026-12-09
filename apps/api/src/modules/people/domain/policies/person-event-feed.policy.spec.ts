import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { CREDIT_GROUP, CREDIT_GROUP_VALUES } from '../constants/credit-group';
import { WORK_EVENT_KIND } from '../constants/work-event-kind';
import { type EventFeedCandidate } from '../entities/person-event-feed';

import { buildEventFeed } from './person-event-feed.policy';

const FOLLOWED_AT = utcDateFromDayId('20261201');
const at = (day: string): Date => utcDateFromDayId(day);

function candidate(overrides: Partial<EventFeedCandidate> = {}): EventFeedCandidate {
  return {
    personTmdbId: 100,
    personName: 'Ann',
    personProfilePath: null,
    personIsAdult: false,
    followedAt: FOLLOWED_AT,
    notifyGroups: null,
    kind: WORK_EVENT_KIND.ANNOUNCED,
    mediaType: MediaType.MOVIE,
    titleTmdbId: 1,
    creditGroups: [CREDIT_GROUP.ACTING],
    jobs: [],
    character: 'Hero',
    title: 'Film',
    posterPath: null,
    releaseDate: '2027-01-01',
    titleStatus: null,
    occurredAt: at('20261205'),
    media: null,
    ...overrides,
  };
}

describe('buildEventFeed', () => {
  it('groups the people of one title into one item, newest title first', () => {
    const feed = buildEventFeed(
      [
        candidate({ titleTmdbId: 1, occurredAt: at('20261203') }),
        candidate({
          personTmdbId: 200,
          personName: 'Bob',
          titleTmdbId: 2,
          occurredAt: at('20261204'),
        }),
        candidate({
          personTmdbId: 300,
          personName: 'Abe',
          titleTmdbId: 1,
          occurredAt: at('20261206'),
        }),
      ],
      { since: null, limit: 10, offset: 0 },
    );

    expect(feed.hasMore).toBe(false);
    expect(feed.items.map((item) => [item.titleTmdbId, item.occurredAt])).toEqual([
      [1, at('20261206')],
      [2, at('20261204')],
    ]);
    expect(feed.items[0].people.map((person) => person.name)).toEqual(['Abe', 'Ann']);
  });

  it('fills the title snapshot from the newest event that knows each field', () => {
    const feed = buildEventFeed(
      [
        candidate({
          occurredAt: at('20261203'),
          releaseDate: '2027-02-01',
          titleStatus: 'Planned',
        }),
        candidate({ personTmdbId: 200, occurredAt: at('20261204'), releaseDate: null }),
      ],
      { since: null, limit: 10, offset: 0 },
    );

    expect(feed.items[0]).toMatchObject({ releaseDate: '2027-02-01', titleStatus: 'Planned' });
  });

  it('keeps only events after both the follow and since', () => {
    const feed = buildEventFeed(
      [
        candidate({ titleTmdbId: 1, occurredAt: at('20261130') }),
        candidate({ titleTmdbId: 2, occurredAt: at('20261203') }),
        candidate({ titleTmdbId: 3, occurredAt: at('20261207') }),
      ],
      { since: at('20261203'), limit: 10, offset: 0 },
    );

    expect(feed.items.map((item) => item.titleTmdbId)).toEqual([3]);
  });

  it('filters by the roles of the follow and drops adult people', () => {
    const feed = buildEventFeed(
      [
        candidate({ titleTmdbId: 1, notifyGroups: [CREDIT_GROUP.DIRECTING] }),
        candidate({
          titleTmdbId: 2,
          notifyGroups: [CREDIT_GROUP.DIRECTING],
          creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.DIRECTING],
        }),
        candidate({ titleTmdbId: 3, personIsAdult: true }),
      ],
      { since: null, limit: 10, offset: 0 },
    );

    expect(feed.items.map((item) => item.titleTmdbId)).toEqual([2]);
  });

  it('separates movies and shows that share a TMDB id and reports more titles', () => {
    const feed = buildEventFeed(
      [
        candidate({ mediaType: MediaType.MOVIE, titleTmdbId: 5 }),
        candidate({ mediaType: MediaType.SHOW, titleTmdbId: 5 }),
      ],
      { since: null, limit: 1, offset: 0 },
    );

    expect(feed.items).toHaveLength(1);
    expect(feed.hasMore).toBe(true);
  });

  it('returns each visible title once and never more than the limit', () => {
    const candidateArb = fc.record({
      personTmdbId: fc.integer({ min: 1, max: 5 }),
      titleTmdbId: fc.integer({ min: 1, max: 6 }),
      mediaType: fc.constantFrom(MediaType.MOVIE, MediaType.SHOW),
      occurredAt: fc.date({ min: at('20261125'), max: at('20261215'), noInvalidDate: true }),
      creditGroups: fc.uniqueArray(fc.constantFrom(...CREDIT_GROUP_VALUES), {
        minLength: 1,
        maxLength: 2,
      }),
      notifyGroups: fc.option(
        fc.uniqueArray(fc.constantFrom(...CREDIT_GROUP_VALUES), { minLength: 1, maxLength: 2 }),
        { nil: null },
      ),
    });
    fc.assert(
      fc.property(
        fc.array(candidateArb, { maxLength: 30 }),
        fc.option(fc.date({ min: at('20261125'), max: at('20261215'), noInvalidDate: true }), {
          nil: null,
        }),
        fc.integer({ min: 1, max: 10 }),
        (rows, since, limit) => {
          const feed = buildEventFeed(
            rows.map((row) => candidate(row)),
            { since, limit, offset: 0 },
          );
          const keys = feed.items.map((item) => `${item.mediaType}_${item.titleTmdbId}`);
          expect(new Set(keys).size).toBe(keys.length);
          expect(feed.items.length).toBeLessThanOrEqual(limit);
          for (const item of feed.items) {
            expect(item.occurredAt.getTime()).toBeGreaterThan(
              Math.max(FOLLOWED_AT.getTime(), since?.getTime() ?? 0),
            );
          }
          const times = feed.items.map((item) => item.occurredAt.getTime());
          expect(times).toEqual([...times].sort((a, b) => b - a));
        },
      ),
    );
  });
});
