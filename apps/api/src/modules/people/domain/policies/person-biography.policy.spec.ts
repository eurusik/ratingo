import * as fc from 'fast-check';

import {
  BIOGRAPHY_LANGUAGE,
  BIOGRAPHY_SOURCE,
  WIKIPEDIA_BIOGRAPHY_OUTCOME,
  WIKIPEDIA_MIN_TIME_LEFT_MS,
} from '../constants/biography.constants';
import { type PersonBiography } from '../entities/person-biography';

import { PERSON_INTERACTIVE_SYNC_BUDGET_MS } from '../constants/person-sync.constants';

import {
  choosePersonBiography,
  hasTimeForWikipedia,
  interactiveSyncDeadlineMs,
  needsWikipediaBiography,
  wikidataIdOf,
  type TmdbBiography,
  type WikipediaBiographyOutcome,
} from './person-biography.policy';

const ARTICLE_URL = 'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81';

const text = fc.string({ minLength: 1, maxLength: 40 });
const language = fc.constantFrom<string | null>(
  BIOGRAPHY_LANGUAGE.UKRAINIAN,
  BIOGRAPHY_LANGUAGE.ENGLISH,
  'de',
  null,
);

const tmdbBiography: fc.Arbitrary<TmdbBiography> = fc.record({
  biography: fc.option(text, { nil: null }),
  biographyLanguage: language,
});

const notUkrainianTmdb = tmdbBiography.filter(
  (tmdb) => tmdb.biography === null || tmdb.biographyLanguage !== BIOGRAPHY_LANGUAGE.UKRAINIAN,
);

const wikipediaOutcome: fc.Arbitrary<WikipediaBiographyOutcome> = fc.oneof(
  fc.record({
    kind: fc.constant(WIKIPEDIA_BIOGRAPHY_OUTCOME.FOUND),
    intro: text,
    articleUrl: fc.constant(ARTICLE_URL),
  }),
  fc.constant({ kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.ABSENT }),
  fc.constant({ kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN }),
);

const storedBiography: fc.Arbitrary<PersonBiography | null> = fc.option(
  fc.record({
    biography: fc.option(text, { nil: null }),
    biographyLanguage: language,
    biographySource: fc.constantFrom(BIOGRAPHY_SOURCE.TMDB, BIOGRAPHY_SOURCE.WIKIPEDIA, null),
    biographySourceUrl: fc.constantFrom(ARTICLE_URL, null),
  }),
  { nil: null },
);

describe('choosePersonBiography', () => {
  it('always keeps a Ukrainian TMDB bio', () => {
    fc.assert(
      fc.property(text, wikipediaOutcome, storedBiography, (biography, wikipedia, stored) => {
        const tmdb = { biography, biographyLanguage: BIOGRAPHY_LANGUAGE.UKRAINIAN };

        expect(choosePersonBiography({ tmdb, wikipedia, stored })).toEqual({
          ...tmdb,
          biographySource: BIOGRAPHY_SOURCE.TMDB,
          biographySourceUrl: null,
        });
      }),
    );
  });

  it('takes the Wikipedia intro over any bio TMDB has in another language', () => {
    fc.assert(
      fc.property(notUkrainianTmdb, text, storedBiography, (tmdb, intro, stored) => {
        const wikipedia = {
          kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.FOUND,
          intro,
          articleUrl: ARTICLE_URL,
        };

        expect(choosePersonBiography({ tmdb, wikipedia, stored })).toEqual({
          biography: intro,
          biographyLanguage: BIOGRAPHY_LANGUAGE.UKRAINIAN,
          biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
          biographySourceUrl: ARTICLE_URL,
        });
      }),
    );
  });

  it('falls back to the TMDB bio when Ukrainian Wikipedia has no article', () => {
    fc.assert(
      fc.property(notUkrainianTmdb, storedBiography, (tmdb, stored) => {
        const chosen = choosePersonBiography({
          tmdb,
          wikipedia: { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.ABSENT },
          stored,
        });

        expect(chosen.biography).toBe(tmdb.biography);
        expect(chosen.biographySourceUrl).toBeNull();
      }),
    );
  });

  it('keeps a stored Ukrainian bio when Wikipedia could not be checked', () => {
    fc.assert(
      fc.property(notUkrainianTmdb, storedBiography, (tmdb, stored) => {
        const chosen = choosePersonBiography({
          tmdb,
          wikipedia: { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN },
          stored,
        });
        const storedUkrainian =
          stored?.biography != null && stored.biographyLanguage === BIOGRAPHY_LANGUAGE.UKRAINIAN;

        expect(chosen).toEqual(
          storedUkrainian
            ? stored
            : choosePersonBiography({
                tmdb,
                wikipedia: { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.ABSENT },
                stored: null,
              }),
        );
      }),
    );
  });

  it('never names a source or link without a bio', () => {
    const noBiography = {
      biography: null,
      biographyLanguage: null,
      biographySource: null,
      biographySourceUrl: null,
    };
    fc.assert(
      fc.property(tmdbBiography, wikipediaOutcome, storedBiography, (tmdb, wikipedia, stored) => {
        const chosen = choosePersonBiography({ tmdb, wikipedia, stored });

        expect(chosen.biography === null ? chosen : noBiography).toEqual(noBiography);
      }),
    );
  });

  it('keeps the English bio of a person with no Ukrainian text anywhere', () => {
    expect(
      choosePersonBiography({
        tmdb: { biography: 'Irish actor.', biographyLanguage: BIOGRAPHY_LANGUAGE.ENGLISH },
        wikipedia: { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN },
        stored: null,
      }),
    ).toEqual({
      biography: 'Irish actor.',
      biographyLanguage: BIOGRAPHY_LANGUAGE.ENGLISH,
      biographySource: BIOGRAPHY_SOURCE.TMDB,
      biographySourceUrl: null,
    });
  });
});

describe('needsWikipediaBiography', () => {
  it('asks only for people who are not adult and lack a Ukrainian TMDB bio', () => {
    fc.assert(
      fc.property(tmdbBiography, fc.boolean(), (tmdb, isAdult) => {
        const ukrainian =
          tmdb.biography !== null && tmdb.biographyLanguage === BIOGRAPHY_LANGUAGE.UKRAINIAN;

        expect(needsWikipediaBiography({ ...tmdb, isAdult })).toBe(!isAdult && !ukrainian);
      }),
    );
  });
});

describe('wikidataIdOf', () => {
  it('reads a well-formed Wikidata item id', () => {
    expect(wikidataIdOf({ wikidata: 'Q81520' })).toBe('Q81520');
  });

  it('ignores a missing id', () => {
    expect(wikidataIdOf({})).toBeNull();
  });

  it.each(['', 'P31', 'Q0', 'Q1&x=y', 'q42'])('ignores the malformed id %p', (wikidata) => {
    expect(wikidataIdOf({ wikidata })).toBeNull();
  });
});

describe('interactive Wikipedia budget', () => {
  const startedAtMs = 1_796_904_000_000;
  const deadlineMs = interactiveSyncDeadlineMs(startedAtMs);

  it('ends the interactive sync a fixed budget after it started', () => {
    expect(deadlineMs - startedAtMs).toBe(PERSON_INTERACTIVE_SYNC_BUDGET_MS);
  });

  it('asks Wikipedia only while enough time is left', () => {
    fc.assert(
      fc.property(fc.nat({ max: 10_000 }), (elapsedMs) => {
        const timeLeftMs = PERSON_INTERACTIVE_SYNC_BUDGET_MS - elapsedMs;

        expect(hasTimeForWikipedia(deadlineMs, startedAtMs + elapsedMs)).toBe(
          timeLeftMs >= WIKIPEDIA_MIN_TIME_LEFT_MS,
        );
      }),
    );
  });
});
