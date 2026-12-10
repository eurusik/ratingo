import { MediaType } from '@/common/enums/media-type.enum';
import { PERSON_CREDIT_TYPE } from '@/modules/shared/contracts';

import {
  TMDB_PERSON_ENGLISH_BIO,
  TMDB_PERSON_UKRAINIAN_BIO,
  buildTmdbPersonFixture,
} from '../__fixtures__/tmdb-person.testing';
import type { TmdbPersonResponse } from '../types/tmdb-person.types';

import { TmdbPersonMapper } from './tmdb-person.mapper';

describe('TmdbPersonMapper', () => {
  describe('profile', () => {
    it('maps the profile fields of a full response', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(buildTmdbPersonFixture());

      expect(person).toMatchObject({
        tmdbId: 17419,
        imdbId: 'nm0186505',
        name: 'Bryan Cranston',
        alsoKnownAs: ['Браян Кренстон', 'ブライアン・クランストン'],
        profilePath: '/7Jahy5LZX2Fo8fGJltMreAI49hC.jpg',
        knownForDepartment: 'Acting',
        birthday: '1956-03-07',
        deathday: null,
        placeOfBirth: 'Hollywood, Los Angeles, California, USA',
        gender: 2,
        popularity: 31.457,
        isAdult: false,
      });
    });

    it('turns empty strings and missing numbers into null, never 0', () => {
      const person = TmdbPersonMapper.toNormalizedPerson({
        id: 7,
        name: 'Somebody',
        imdb_id: '',
        profile_path: '',
        known_for_department: '',
        birthday: '',
        deathday: '',
        place_of_birth: '  ',
        gender: 0,
        popularity: null,
      });

      expect(person).toMatchObject({
        imdbId: null,
        profilePath: null,
        knownForDepartment: null,
        birthday: null,
        deathday: null,
        placeOfBirth: null,
        gender: null,
        popularity: null,
        isAdult: false,
        alsoKnownAs: [],
        credits: [],
      });
    });

    it('drops dates that are not YYYY-MM-DD', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({ birthday: '1956', deathday: '2024-13-45' }),
      );

      expect(person.birthday).toBeNull();
      expect(person.deathday).toBeNull();
    });

    it('keeps a death date', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({ deathday: '2030-01-02' }),
      );

      expect(person.deathday).toBe('2030-01-02');
    });

    it('falls back to the IMDb id of external_ids when the top level has none', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(buildTmdbPersonFixture({ imdb_id: null }));

      expect(person.imdbId).toBe('nm0186505');
    });
  });

  describe('biography', () => {
    it('uses the Ukrainian biography', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(buildTmdbPersonFixture());

      expect(person.biography).toBe(TMDB_PERSON_UKRAINIAN_BIO);
      expect(person.biographyLanguage).toBe('uk');
    });

    it('uses the Ukrainian biography when the translations list is missing', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({ translations: undefined }),
      );

      expect(person.biography).toBe(TMDB_PERSON_UKRAINIAN_BIO);
      expect(person.biographyLanguage).toBe('uk');
    });

    it('falls back to the English translation when the Ukrainian one is empty', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({
          biography: '',
          translations: {
            translations: [
              {
                iso_639_1: 'uk',
                iso_3166_1: 'UA',
                data: { biography: '' },
              },
              {
                iso_639_1: 'en',
                iso_3166_1: 'US',
                data: { biography: TMDB_PERSON_ENGLISH_BIO },
              },
            ],
          },
        }),
      );

      expect(person.biography).toBe(TMDB_PERSON_ENGLISH_BIO);
      expect(person.biographyLanguage).toBe('en');
    });

    it('labels an English text returned in the localized field as English', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({
          biography: TMDB_PERSON_ENGLISH_BIO,
          translations: {
            translations: [
              { iso_639_1: 'en', iso_3166_1: 'US', data: { biography: TMDB_PERSON_ENGLISH_BIO } },
            ],
          },
        }),
      );

      expect(person.biography).toBe(TMDB_PERSON_ENGLISH_BIO);
      expect(person.biographyLanguage).toBe('en');
    });

    it('returns null for both fields when there is no biography at all', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({
          biography: '   ',
          translations: {
            translations: [
              { iso_639_1: 'en', iso_3166_1: 'US', data: { biography: '' } },
              { iso_639_1: 'uk', iso_3166_1: 'UA', data: { biography: null } },
            ],
          },
        }),
      );

      expect(person.biography).toBeNull();
      expect(person.biographyLanguage).toBeNull();
    });

    it('returns null when biography and translations are absent', () => {
      const person = TmdbPersonMapper.toNormalizedPerson({ id: 1, name: 'No Bio' });

      expect(person.biography).toBeNull();
      expect(person.biographyLanguage).toBeNull();
    });
  });

  describe('external ids', () => {
    it('keeps only non-empty string values', () => {
      const person = TmdbPersonMapper.toNormalizedPerson(buildTmdbPersonFixture());

      expect(person.externalIds).toEqual({
        imdb: 'nm0186505',
        facebook: 'BryanCranston',
        instagram: 'bryancranston',
        twitter: 'BryanCranston',
        wikidata: 'Q23547',
      });
    });

    it('is empty when TMDB has no external ids', () => {
      const person = TmdbPersonMapper.toNormalizedPerson({
        id: 3,
        name: 'Nobody',
        external_ids: { imdb_id: null, instagram_id: '' },
      });

      expect(person.externalIds).toEqual({});
    });
  });

  describe('credits', () => {
    const person = TmdbPersonMapper.toNormalizedPerson(buildTmdbPersonFixture());
    const find = (creditType: string, titleTmdbId: number) =>
      person.credits.find(
        (credit) => credit.creditType === creditType && credit.titleTmdbId === titleTmdbId,
      );

    it('keeps every cast and crew credit', () => {
      expect(person.credits).toHaveLength(5);
      expect(person.credits.filter((c) => c.creditType === PERSON_CREDIT_TYPE.CAST)).toHaveLength(
        3,
      );
      expect(person.credits.filter((c) => c.creditType === PERSON_CREDIT_TYPE.CREW)).toHaveLength(
        2,
      );
    });

    it('maps a movie cast credit', () => {
      expect(find('cast', 124905)).toEqual({
        mediaType: MediaType.MOVIE,
        titleTmdbId: 124905,
        creditType: 'cast',
        department: null,
        job: null,
        character: 'Joe Brody',
        episodeCount: null,
        order: 1,
        title: 'Ґодзілла',
        originalTitle: 'Godzilla',
        posterPath: '/eQNqbxbUCRDT0TpAvnoLbBskVHT.jpg',
        releaseDate: '2014-05-14',
        genreIds: [878, 28, 12],
        voteCount: 14020,
        voteAverage: 6.2,
        popularity: 52.1,
        isAdult: false,
      });
    });

    it('maps a TV cast credit with name, first air date and episode count', () => {
      expect(find('cast', 1396)).toMatchObject({
        mediaType: MediaType.SHOW,
        title: 'Пуститися берега',
        originalTitle: 'Breaking Bad',
        releaseDate: '2008-01-20',
        character: 'Walter White',
        episodeCount: 62,
        order: null,
      });
    });

    it('maps empty character, empty date and missing poster to null', () => {
      expect(find('cast', 2190)).toMatchObject({
        character: null,
        releaseDate: null,
        posterPath: null,
        episodeCount: 151,
      });
    });

    it('maps crew credits with department and job and no character', () => {
      expect(find('crew', 17654)).toMatchObject({
        mediaType: MediaType.MOVIE,
        creditType: 'crew',
        department: 'Production',
        job: 'Executive Producer',
        character: null,
        order: null,
        episodeCount: null,
      });
      expect(find('crew', 1396)).toMatchObject({
        mediaType: MediaType.SHOW,
        department: 'Directing',
        job: 'Director',
        character: null,
        episodeCount: 1,
      });
    });

    it('keeps a title that appears as both cast and crew', () => {
      expect(find('cast', 1396)).toBeDefined();
      expect(find('crew', 1396)).toBeDefined();
    });

    it('skips credits with an unknown media type', () => {
      const credits = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({
          combined_credits: {
            cast: [{ id: 5, media_type: 'person' as 'movie', title: 'Not a title' }],
            crew: [],
          },
        }),
      ).credits;

      expect(credits).toEqual([]);
    });

    it('falls back to the original title when the localized one is missing', () => {
      const [credit] = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({
          combined_credits: {
            cast: [{ id: 9, media_type: 'movie', title: '', original_title: 'Original Only' }],
          },
        }),
      ).credits;

      expect(credit.title).toBe('Original Only');
    });

    it('skips credits whose media type is an Object prototype key', () => {
      const credits = TmdbPersonMapper.toNormalizedPerson(
        buildTmdbPersonFixture({
          combined_credits: {
            cast: [{ id: 6, media_type: 'constructor' as 'movie', title: 'Odd' }],
          },
        }),
      ).credits;

      expect(credits).toEqual([]);
    });

    it('returns no credits when combined_credits is missing', () => {
      const withoutCredits: TmdbPersonResponse = { id: 4, name: 'No Credits' };

      expect(TmdbPersonMapper.toNormalizedPerson(withoutCredits).credits).toEqual([]);
    });
  });
});
