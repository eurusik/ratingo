import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';
import { PERSON_CREDIT_TYPE, type NormalizedPersonCredit } from '@/modules/shared/contracts';

import { TMDB_GENRE_NEWS, TMDB_GENRE_TALK } from '../constants/credit-classification.constants';
import { CREDIT_GROUP_VALUES } from '../constants/credit-group';
import { type PersonCredit } from '../entities/person-credit';
import { personCreditKeyOf } from '../utils/person-credit-key';

const DAY_MIN = utcDateFromDayId('19500101');
const DAY_MAX = utcDateFromDayId('20351231');
const ISO_DAY_LENGTH = 10;
const GENRE_DRAMA = 18;
const GENRE_COMEDY = 35;
const GENRE_DOCUMENTARY = 99;
const GENRE_SCI_FI_FANTASY = 10765;

export const mediaTypeArb = fc.constantFrom(MediaType.MOVIE, MediaType.SHOW);

const calendarDateArb = fc
  .date({ min: DAY_MIN, max: DAY_MAX, noInvalidDate: true })
  .map((date) => date.toISOString().slice(0, ISO_DAY_LENGTH));

const genreIdsArb = fc.uniqueArray(
  fc.constantFrom(
    GENRE_DRAMA,
    GENRE_COMEDY,
    GENRE_DOCUMENTARY,
    TMDB_GENRE_NEWS,
    TMDB_GENRE_TALK,
    GENRE_SCI_FI_FANTASY,
  ),
  {
    maxLength: 3,
  },
);

const jobArb = fc.oneof(
  fc.constantFrom(
    'Director',
    'Screenplay',
    'Writer',
    'Story',
    'Novel',
    'Teleplay',
    'Characters',
    'Creator',
    'Producer',
    'Executive Producer',
    'Editor',
    ' Writer ',
  ),
  fc.string({ maxLength: 12 }),
);

const characterArb = fc.oneof(
  fc.constantFrom('Self', 'Himself (uncredited)', 'Herself - Guest', 'Tony Stark', 'Ken', ''),
  fc.string({ maxLength: 12 }),
);

const optionalCount = fc.option(fc.nat({ max: 50_000 }), { nil: null });
const optionalAverage = fc.option(fc.double({ min: 0, max: 10, noNaN: true }), { nil: null });

export const rawCreditArb: fc.Arbitrary<NormalizedPersonCredit> = fc.record({
  mediaType: mediaTypeArb,
  titleTmdbId: fc.integer({ min: 1, max: 8 }),
  creditType: fc.constantFrom(PERSON_CREDIT_TYPE.CAST, PERSON_CREDIT_TYPE.CREW),
  department: fc.option(fc.constantFrom('Directing', 'Writing', 'Production', 'Creator'), {
    nil: null,
  }),
  job: fc.option(jobArb, { nil: null }),
  character: fc.option(characterArb, { nil: null }),
  episodeCount: fc.option(fc.nat({ max: 200 }), { nil: null }),
  order: fc.option(fc.nat({ max: 80 }), { nil: null }),
  title: fc.constantFrom('Barbie', 'Oppenheimer', 'Fargo', ''),
  originalTitle: fc.option(fc.constantFrom('Barbie', 'Oppenheimer'), { nil: null }),
  posterPath: fc.option(fc.constantFrom('/a.jpg', '/b.jpg'), { nil: null }),
  releaseDate: fc.option(calendarDateArb, { nil: null }),
  genreIds: genreIdsArb,
  voteCount: optionalCount,
  voteAverage: optionalAverage,
  popularity: optionalAverage,
  isAdult: fc.oneof(
    { weight: 9, arbitrary: fc.constant(false) },
    { weight: 1, arbitrary: fc.constant(true) },
  ),
});

export const personCreditArb: fc.Arbitrary<PersonCredit> = fc.record({
  mediaType: mediaTypeArb,
  titleTmdbId: fc.integer({ min: 1, max: 40 }),
  creditGroups: fc.subarray(CREDIT_GROUP_VALUES, { minLength: 1 }),
  jobs: fc.uniqueArray(fc.constantFrom('Director', 'Screenplay', 'Writer', 'Creator'), {
    maxLength: 3,
  }),
  character: fc.option(fc.constantFrom('Ken', 'Self', 'Tony Stark'), { nil: null }),
  title: fc.constantFrom('Barbie', 'Oppenheimer', 'Fargo'),
  originalTitle: fc.option(fc.constantFrom('Barbie', 'Oppenheimer'), { nil: null }),
  posterPath: fc.option(fc.constantFrom('/a.jpg', '/b.jpg'), { nil: null }),
  releaseDate: fc.option(calendarDateArb, { nil: null }),
  episodeCount: fc.option(fc.nat({ max: 200 }), { nil: null }),
  billingOrder: fc.option(fc.nat({ max: 80 }), { nil: null }),
  genreIds: genreIdsArb,
  voteCount: optionalCount,
  voteAverage: optionalAverage,
  popularity: optionalAverage,
  knownForRank: fc.option(fc.integer({ min: 1, max: 12 }), { nil: null }),
  isBaseline: fc.boolean(),
});

export const uniquePersonCreditsArb = (maxLength: number): fc.Arbitrary<PersonCredit[]> =>
  fc.uniqueArray(personCreditArb, { selector: personCreditKeyOf, maxLength });

export function withPermutation<T>(arb: fc.Arbitrary<T[]>): fc.Arbitrary<[T[], T[]]> {
  return arb.chain((items) =>
    fc.tuple(
      fc.constant(items),
      fc.shuffledSubarray(items, { minLength: items.length, maxLength: items.length }),
    ),
  );
}
