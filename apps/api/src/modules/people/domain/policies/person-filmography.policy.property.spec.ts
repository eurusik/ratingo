import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP_VALUES } from '../constants/credit-group';
import { KNOWN_FOR_LIMIT } from '../constants/known-for.constants';
import { PERSON_CREDITS_SORT_VALUES, PERSON_PAGE_LIMITS } from '../constants/person-page.constants';
import { uniquePersonCreditsArb } from '../testing/person-credit-arbitraries.testing';
import { type CatalogTitleFacts } from '../types/person-catalog-facts.types';
import { type PersonCreditsFilter, type PersonCreditView } from '../types/person-read.types';
import { personCreditKeyOf } from '../utils/person-credit-key';

import {
  comingUpOf,
  knownForOf,
  personCreditViewsOf,
  sliceCredits,
  summarizeCreditGroups,
} from './person-filmography.policy';

const TODAY = '2026-12-09';

const factsArb: fc.Arbitrary<CatalogTitleFacts> = fc.record({
  mediaItemId: fc.uuid(),
  slug: fc.constantFrom('barbie', 'fargo'),
  title: fc.constant('T'),
  posterPath: fc.constantFrom(null, '/catalog.jpg'),
  releaseDate: fc.constant(null),
  status: fc.option(fc.constantFrom('Released', 'Post Production', 'Returning Series'), {
    nil: null,
  }),
  qualityScore: fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }),
  ratingImdb: fc.option(fc.double({ min: -1, max: 10, noNaN: true }), { nil: null }),
  ratingRottenTomatoes: fc.option(fc.integer({ min: -1, max: 100 }), { nil: null }),
});

const viewsArb: fc.Arbitrary<PersonCreditView[]> = uniquePersonCreditsArb(40).chain((credits) =>
  fc
    .array(fc.option(factsArb, { nil: undefined }), {
      minLength: credits.length,
      maxLength: credits.length,
    })
    .map((facts) => {
      const byKey = new Map<string, CatalogTitleFacts>();
      credits.forEach((credit, index) => {
        const fact = facts[index];
        if (fact !== undefined) {
          byKey.set(personCreditKeyOf(credit), fact);
        }
      });
      return personCreditViewsOf(credits, byKey, TODAY);
    }),
);

const filterArb: fc.Arbitrary<PersonCreditsFilter> = fc.record({
  group: fc.constantFrom(...CREDIT_GROUP_VALUES),
  type: fc.option(fc.constantFrom(MediaType.MOVIE, MediaType.SHOW), { nil: undefined }),
  decade: fc.option(fc.integer({ min: 1950, max: 2035 }), { nil: undefined }),
  upcoming: fc.boolean(),
  sort: fc.constantFrom(...PERSON_CREDITS_SORT_VALUES),
  limit: fc.integer({ min: 1, max: 10 }),
  offset: fc.constant(0),
});

const keyOf = (view: PersonCreditView): string => personCreditKeyOf(view.credit);

describe('person filmography policy (properties)', () => {
  it('shows the poster of the catalog and falls back to the one of the credit', () => {
    fc.assert(
      fc.property(uniquePersonCreditsArb(5), factsArb, (credits, facts) => {
        const byKey = new Map(credits.map((credit) => [personCreditKeyOf(credit), facts]));
        const posters = personCreditViewsOf(credits, byKey, TODAY).map(
          ({ credit }) => credit.posterPath,
        );
        expect(posters).toEqual(credits.map(({ posterPath }) => facts.posterPath ?? posterPath));
      }),
    );
  });

  it('pages through every matching credit exactly once, undated last', () => {
    fc.assert(
      fc.property(viewsArb, filterArb, (views, filter) => {
        const everything = sliceCredits(views, { ...filter, limit: views.length + 1 }).items;
        const paged: PersonCreditView[] = [];
        for (let offset = 0; offset <= views.length; offset += filter.limit) {
          const slice = sliceCredits(views, { ...filter, offset });
          paged.push(...slice.items);
          expect(slice.hasMore).toBe(offset + filter.limit < everything.length);
        }
        expect(paged.map(keyOf)).toEqual(everything.map(keyOf));
        const undated = everything.map((view) => view.credit.releaseDate === null);
        expect(undated).toEqual([...undated].sort((a, b) => Number(a) - Number(b)));
      }),
    );
  });

  it('keeps only credits that pass every filter', () => {
    fc.assert(
      fc.property(viewsArb, filterArb, (views, filter) => {
        const { items } = sliceCredits(views, { ...filter, limit: views.length + 1 });
        for (const view of items) {
          expect(view.credit.creditGroups).toContain(filter.group);
          expect(filter.type === undefined || view.credit.mediaType === filter.type).toBe(true);
          expect(!filter.upcoming || view.isUpcoming).toBe(true);
          expect(filter.decade === undefined || view.credit.releaseDate !== null).toBe(true);
        }
      }),
    );
  });

  it('breaks every tie by the credit key, so the order is total', () => {
    fc.assert(
      fc.property(viewsArb, filterArb, (views, filter) => {
        const reversed = [...views].reverse();
        const forward = sliceCredits(views, { ...filter, limit: views.length + 1 }).items;
        const backward = sliceCredits(reversed, { ...filter, limit: views.length + 1 }).items;
        expect(backward.map(keyOf)).toEqual(forward.map(keyOf));
      }),
    );
  });

  it('counts each group the way the page shows it', () => {
    fc.assert(
      fc.property(viewsArb, (views) => {
        const summaries = summarizeCreditGroups(views);
        expect(summaries.map((summary) => summary.group)).toEqual(
          CREDIT_GROUP_VALUES.filter((group) =>
            views.some((view) => view.credit.creditGroups.includes(group)),
          ),
        );
        for (const summary of summaries) {
          const inGroup = views.filter((view) => view.credit.creditGroups.includes(summary.group));
          expect(summary.total).toBe(inGroup.length);
          expect(summary.movies + summary.shows).toBe(summary.total);
          expect(summary.upcoming).toBe(inGroup.filter((view) => view.isUpcoming).length);
        }
      }),
    );
  });

  it('lists coming up and known for within their limits and in order', () => {
    fc.assert(
      fc.property(viewsArb, (views) => {
        const comingUp = comingUpOf(views);
        expect(comingUp.length).toBeLessThanOrEqual(PERSON_PAGE_LIMITS.COMING_UP);
        expect(comingUp.every((view) => view.isUpcoming)).toBe(true);
        const dates = comingUp.map((view) => view.credit.releaseDate ?? '9999-99-99');
        expect(dates).toEqual([...dates].sort());

        const knownFor = knownForOf(views);
        expect(knownFor.length).toBeLessThanOrEqual(KNOWN_FOR_LIMIT);
        const ranks = knownFor.map((view) => view.credit.knownForRank ?? 0);
        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
        expect(knownFor.length).toBe(
          Math.min(
            KNOWN_FOR_LIMIT,
            views.filter((view) => view.credit.knownForRank !== null).length,
          ),
        );
      }),
    );
  });

  it('links a credit to its catalog title and never shows a rating of zero or less', () => {
    fc.assert(
      fc.property(viewsArb, (views) => {
        for (const view of views) {
          expect(view.status === null || view.media !== null).toBe(true);
          const ratings = view.media?.externalRatings;
          expect(ratings === undefined || ratings.imdb === null || ratings.imdb > 0).toBe(true);
          expect(
            ratings === undefined || ratings.rottenTomatoes === null || ratings.rottenTomatoes > 0,
          ).toBe(true);
        }
      }),
    );
  });
});
