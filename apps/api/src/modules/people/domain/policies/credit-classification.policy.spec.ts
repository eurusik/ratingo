import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { PERSON_CREDIT_TYPE } from '@/modules/shared/contracts';

import { CREDIT_GROUP } from '../constants/credit-group';
import { mediaTypeArb, rawCreditArb } from '../testing/person-credit-arbitraries.testing';

import {
  creditGroupOf,
  isDroppedCredit,
  isSelfAppearance,
  type GroupableCredit,
} from './credit-classification.policy';

const crew = (job: string | null, mediaType = MediaType.MOVIE): GroupableCredit => ({
  mediaType,
  creditType: PERSON_CREDIT_TYPE.CREW,
  job,
});

describe('creditGroupOf', () => {
  it.each([
    ['Director', CREDIT_GROUP.DIRECTING],
    ['Screenplay', CREDIT_GROUP.WRITING],
    ['Writer', CREDIT_GROUP.WRITING],
    ['Story', CREDIT_GROUP.WRITING],
    ['Novel', CREDIT_GROUP.WRITING],
    ['Teleplay', CREDIT_GROUP.WRITING],
    ['Characters', CREDIT_GROUP.WRITING],
    ['Author', CREDIT_GROUP.WRITING],
    ['Producer', null],
    ['Director of Photography', null],
    ['Assistant Director', null],
    [null, null],
  ])('maps the crew job %p to %p', (job, group) => {
    expect(creditGroupOf(crew(job))).toBe(group);
  });

  it('maps Creator only on shows', () => {
    expect(creditGroupOf(crew('Creator', MediaType.SHOW))).toBe(CREDIT_GROUP.CREATOR);
    expect(creditGroupOf(crew('Creator', MediaType.MOVIE))).toBeNull();
  });

  it('ignores case and surrounding spaces in the job', () => {
    expect(creditGroupOf(crew('  director '))).toBe(CREDIT_GROUP.DIRECTING);
  });

  it('maps every cast credit to acting', () => {
    fc.assert(
      fc.property(mediaTypeArb, fc.option(fc.string(), { nil: null }), (mediaType, job) => {
        expect(creditGroupOf({ mediaType, creditType: PERSON_CREDIT_TYPE.CAST, job })).toBe(
          CREDIT_GROUP.ACTING,
        );
      }),
    );
  });
});

describe('isSelfAppearance', () => {
  it.each(['Self', 'Himself', 'Herself', 'Themselves', 'Self (uncredited)', 'Himself - Host'])(
    'treats the character %p as a self appearance',
    (character) => {
      expect(isSelfAppearance({ character, genreIds: [18] })).toBe(true);
    },
  );

  it.each(['Ken', 'Selfridge', 'Tony Stark', 'Mr. Self-Help'])(
    'keeps the character %p',
    (character) => {
      expect(isSelfAppearance({ character, genreIds: [18] })).toBe(false);
    },
  );

  it('treats any role on a talk or news title as a self appearance', () => {
    expect(isSelfAppearance({ character: 'Ken', genreIds: [35, 10767] })).toBe(true);
    expect(isSelfAppearance({ character: null, genreIds: [10763] })).toBe(true);
  });
});

describe('isDroppedCredit', () => {
  it('drops every adult credit', () => {
    fc.assert(
      fc.property(rawCreditArb, (credit) => {
        expect(isDroppedCredit({ ...credit, isAdult: true })).toBe(true);
      }),
    );
  });

  it('keeps crew work on talk shows', () => {
    expect(
      isDroppedCredit({
        ...crew('Creator', MediaType.SHOW),
        character: null,
        genreIds: [10767],
        isAdult: false,
      }),
    ).toBe(false);
  });
});
