import { getDictionary } from '@/shared/i18n';
import { creditFixture, imageFixture } from './person-fixtures.testing';
import { creditRolesNote, creditTitle, toCreditTile, withoutCredits } from './person-credits';

const uk = getDictionary('uk');
const en = getDictionary('en');

describe('toCreditTile', () => {
  it('maps a catalog credit to a poster tile with the score and ratings', () => {
    const tile = toCreditTile(creditFixture({ poster: imageFixture('dune.jpg') }), uk);

    expect(tile).toMatchObject({
      kind: 'catalog',
      key: 'movie-438631',
      media: {
        mediaItemId: 'media-dune',
        type: 'movie',
        slug: 'dune',
        title: 'Дюна',
        year: 2021,
        posterUrl: 'small/dune.jpg',
        score: 8,
        imdbRating: 8,
        criticsPercent: 83,
      },
    });
  });

  it('leaves out unknown scores and ratings', () => {
    const tile = toCreditTile(
      creditFixture({
        releaseDate: null,
        media: {
          id: 'media-x',
          slug: 'x',
          stats: { qualityScore: null },
          externalRatings: { imdb: null, rottenTomatoes: null },
        },
      }),
      uk,
    );

    expect(tile.kind === 'catalog' && tile.media).toMatchObject({
      year: undefined,
      score: undefined,
      imdbRating: undefined,
      criticsPercent: undefined,
    });
  });

  it('marks a title that is not in Ratingo as missing', () => {
    expect(toCreditTile(creditFixture({ media: null, mediaType: 'show' }), uk)).toMatchObject({
      kind: 'missing',
      key: 'show-438631',
      title: 'Дюна',
    });
  });
});

describe('creditTitle', () => {
  it.each(['Untitled James Bond Film', 'untitled Villeneuve project', '  Untitled'])(
    'replaces the placeholder title %p',
    (title) => {
      expect(creditTitle({ title }, uk)).toBe('Назву ще не оголосили');
    },
  );

  it('keeps a real title that only contains the word', () => {
    expect(creditTitle({ title: 'The Untitled Story' }, uk)).toBe('The Untitled Story');
  });
});

describe('creditRolesNote', () => {
  it('names one role', () => {
    expect(creditRolesNote(['directing'], uk)).toBe('Режисура');
  });

  it('joins two roles in the canonical order', () => {
    expect(creditRolesNote(['writing', 'directing'], uk)).toBe('Режисура і сценарій');
    expect(creditRolesNote(['writing', 'directing'], en)).toBe('Directing and writing');
  });

  it('lists three roles with a comma before the last join', () => {
    expect(creditRolesNote(['acting', 'writing', 'directing'], uk)).toBe(
      'Режисура, сценарій і акторська роль',
    );
  });
});

describe('withoutCredits', () => {
  it('drops the credits already shown elsewhere', () => {
    const dune = creditFixture();
    const arrival = creditFixture({ tmdbId: 329865, title: 'Прибуття' });
    const duneShow = creditFixture({ mediaType: 'show' });

    expect(withoutCredits([dune, arrival, duneShow], [dune])).toEqual([arrival, duneShow]);
  });
});
