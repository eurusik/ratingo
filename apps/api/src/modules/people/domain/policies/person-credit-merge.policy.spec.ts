import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { PERSON_CREDIT_TYPE, type NormalizedPersonCredit } from '@/modules/shared/contracts';

import { CREDIT_GROUP } from '../constants/credit-group';
import { rawCreditArb, withPermutation } from '../testing/person-credit-arbitraries.testing';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

import { creditGroupOf, isDroppedCredit } from './credit-classification.policy';
import { mergePersonCredits } from './person-credit-merge.policy';

const rawCreditsArb = fc.array(rawCreditArb, { maxLength: 30 });

const keptCredits = (credits: readonly NormalizedPersonCredit[]): NormalizedPersonCredit[] =>
  credits.filter((credit) => !isDroppedCredit(credit) && creditGroupOf(credit) !== null);

function rawCredit(overrides: Partial<NormalizedPersonCredit>): NormalizedPersonCredit {
  return {
    mediaType: MediaType.MOVIE,
    titleTmdbId: 346698,
    creditType: PERSON_CREDIT_TYPE.CAST,
    department: null,
    job: null,
    character: null,
    episodeCount: null,
    order: null,
    title: 'Barbie',
    originalTitle: 'Barbie',
    posterPath: '/iuFNMS8U5cb6xfzi51Dbkovj7vM.jpg',
    releaseDate: '2023-07-19',
    genreIds: [35, 12, 14],
    voteCount: 9800,
    voteAverage: 7,
    popularity: 120.5,
    isAdult: false,
    ...overrides,
  };
}

describe('mergePersonCredits - examples', () => {
  it('merges a director who also wrote the film into one credit', () => {
    const credits = mergePersonCredits([
      rawCredit({ creditType: PERSON_CREDIT_TYPE.CREW, department: 'Writing', job: 'Screenplay' }),
      rawCredit({ creditType: PERSON_CREDIT_TYPE.CREW, department: 'Directing', job: 'Director' }),
      rawCredit({ creditType: PERSON_CREDIT_TYPE.CREW, department: 'Production', job: 'Producer' }),
    ]);

    expect(credits).toHaveLength(1);
    expect(credits[0]).toMatchObject({
      mediaType: MediaType.MOVIE,
      titleTmdbId: 346698,
      creditGroups: [CREDIT_GROUP.DIRECTING, CREDIT_GROUP.WRITING],
      jobs: ['Director', 'Screenplay'],
      character: null,
      billingOrder: null,
      knownForRank: null,
      isBaseline: false,
    });
  });

  it('drops talk-show and self appearances of an actor', () => {
    const credits = mergePersonCredits([
      rawCredit({ character: 'Ken', order: 1 }),
      rawCredit({
        mediaType: MediaType.SHOW,
        titleTmdbId: 59941,
        title: 'The Tonight Show Starring Jimmy Fallon',
        character: 'Self - Guest',
        genreIds: [10767, 35],
        episodeCount: 4,
      }),
      rawCredit({
        titleTmdbId: 1103,
        title: 'Being Ryan',
        character: 'Himself (uncredited)',
        genreIds: [99],
      }),
      rawCredit({ titleTmdbId: 9, title: 'Late Show', character: 'Ken', genreIds: [10767] }),
    ]);

    expect(credits.map(personCreditKeyOf)).toEqual(['movie_346698']);
    expect(credits[0]).toMatchObject({ creditGroups: [CREDIT_GROUP.ACTING], character: 'Ken' });
  });

  it('drops adult credits', () => {
    expect(mergePersonCredits([rawCredit({ character: 'Ken', isAdult: true })])).toEqual([]);
  });

  it('keeps the best billing and the most episodes of a TV role listed twice', () => {
    const credits = mergePersonCredits([
      rawCredit({
        mediaType: MediaType.SHOW,
        titleTmdbId: 60622,
        character: 'Lorne Malvo',
        order: 4,
        episodeCount: 10,
      }),
      rawCredit({
        mediaType: MediaType.SHOW,
        titleTmdbId: 60622,
        character: 'Lorne Malvo',
        order: 0,
        episodeCount: 3,
      }),
    ]);

    expect(credits[0]).toMatchObject({
      billingOrder: 0,
      episodeCount: 10,
      character: 'Lorne Malvo',
    });
  });
});

describe('mergePersonCredits - properties', () => {
  it('is deterministic and independent of input order', () => {
    fc.assert(
      fc.property(withPermutation(rawCreditsArb), ([credits, shuffled]) => {
        expect(mergePersonCredits(shuffled)).toEqual(mergePersonCredits(credits));
      }),
    );
  });

  it('returns one credit per title, sorted by title key', () => {
    fc.assert(
      fc.property(rawCreditsArb, (credits) => {
        const merged = mergePersonCredits(credits);
        const keys = merged.map(personCreditKeyOf);
        expect(new Set(keys).size).toBe(keys.length);
        expect([...merged].sort(comparePersonCreditKeys)).toEqual(merged);
      }),
    );
  });

  it('never loses a group or a job of a kept credit', () => {
    fc.assert(
      fc.property(rawCreditsArb, (credits) => {
        const mergedByKey = new Map(
          mergePersonCredits(credits).map((c) => [personCreditKeyOf(c), c]),
        );
        for (const credit of keptCredits(credits)) {
          const merged = mergedByKey.get(personCreditKeyOf(credit));
          const job = credit.creditType === PERSON_CREDIT_TYPE.CREW ? credit.job?.trim() : '';
          expect(merged?.creditGroups).toContain(creditGroupOf(credit));
          expect(merged?.jobs).toEqual(expect.arrayContaining(job ? [job] : []));
        }
      }),
    );
  });

  it('only keeps titles and groups backed by a kept credit', () => {
    fc.assert(
      fc.property(rawCreditsArb, (credits) => {
        const kept = keptCredits(credits);
        for (const merged of mergePersonCredits(credits)) {
          const titleCredits = kept.filter(
            (credit) => personCreditKeyOf(credit) === personCreditKeyOf(merged),
          );
          expect(titleCredits.length).toBeGreaterThan(0);
          expect(new Set(merged.creditGroups)).toEqual(new Set(titleCredits.map(creditGroupOf)));
          expect(new Set(merged.jobs).size).toBe(merged.jobs.length);
        }
      }),
    );
  });

  it('keeps the best billing order and the largest episode count', () => {
    fc.assert(
      fc.property(rawCreditsArb, (credits) => {
        const kept = keptCredits(credits);
        for (const merged of mergePersonCredits(credits)) {
          const titleCredits = kept.filter(
            (credit) => personCreditKeyOf(credit) === personCreditKeyOf(merged),
          );
          const orders = titleCredits
            .filter((credit) => credit.creditType === PERSON_CREDIT_TYPE.CAST)
            .flatMap((credit) => (credit.order === null ? [] : [credit.order]));
          const episodes = titleCredits.flatMap((credit) =>
            credit.episodeCount === null ? [] : [credit.episodeCount],
          );
          expect(merged.billingOrder).toBe(orders.length > 0 ? Math.min(...orders) : null);
          expect(merged.episodeCount).toBe(episodes.length > 0 ? Math.max(...episodes) : null);
        }
      }),
    );
  });
});
