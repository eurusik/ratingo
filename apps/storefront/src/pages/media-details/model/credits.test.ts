import fc from 'fast-check';
import type { MovieDetails } from '@/shared/api';
import { parseTmdbPersonId, toCredits, warnAboutUnlinkedPeople } from './credits';

type CreditsDto = NonNullable<MovieDetails['credits']>;

function castMember(overrides: Partial<CreditsDto['cast'][number]>): CreditsDto['cast'][number] {
  return {
    personId: 'tmdb:1190668',
    slug: 'timothee-chalamet',
    tmdbId: 1190668,
    name: 'Тімоті Шаламе',
    character: 'Пол Атрід',
    profilePath: null,
    order: 0,
    isStub: false,
    ...overrides,
  };
}

function crewMember(overrides: Partial<CreditsDto['crew'][number]>): CreditsDto['crew'][number] {
  return {
    personId: 'tmdb:137427',
    slug: 'denis-villeneuve',
    tmdbId: 137427,
    name: 'Дені Вільнев',
    job: 'Director',
    department: 'Directing',
    profilePath: null,
    isStub: false,
    ...overrides,
  };
}

describe('parseTmdbPersonId', () => {
  it('reads the TMDB id of a universal person id', () => {
    expect(parseTmdbPersonId('tmdb:456')).toBe(456);
  });

  it.each(['456', 'imdb:nm0000123', 'tmdb:', 'tmdb:0', 'tmdb:0456', 'tmdb:12a', 'tmdb:-4'])(
    'rejects %p',
    (personId) => {
      expect(parseTmdbPersonId(personId)).toBeNull();
    },
  );

  it('rejects ids past the safe integer range', () => {
    expect(parseTmdbPersonId(`tmdb:${Number.MAX_SAFE_INTEGER}0`)).toBeNull();
  });

  it('round-trips every positive safe id', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }), (tmdbId) => {
        expect(parseTmdbPersonId(`tmdb:${tmdbId}`)).toBe(tmdbId);
      }),
    );
  });
});

describe('toCredits', () => {
  it('links each cast member to the person page with the slug', () => {
    const credits = toCredits({ cast: [castMember({})], crew: [] });

    expect(credits.cast[0]?.href).toBe('/people/1190668-timothee-chalamet');
  });

  it('links by the id alone when the person has no slug', () => {
    const credits = toCredits({ cast: [castMember({ slug: null })], crew: [] });

    expect(credits.cast[0]?.href).toBe('/people/1190668');
  });

  it('leaves a person with an unknown id unlinked without logging', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const credits = toCredits({ cast: [castMember({ personId: 'imdb:nm1' })], crew: [] });

    expect(credits.cast[0]?.href).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('links crew names and lists a person once per role', () => {
    const credits = toCredits({
      cast: [],
      crew: [
        crewMember({}),
        crewMember({ job: 'Screenplay', department: 'Writing' }),
        crewMember({ job: 'Writer', department: 'Writing' }),
        crewMember({
          personId: 'tmdb:79',
          slug: 'jon-spaihts',
          name: 'Джон Спейгтс',
          job: 'Screenplay',
          department: 'Writing',
        }),
      ],
    });

    expect(credits.directors).toEqual([
      { id: 'tmdb:137427', name: 'Дені Вільнев', href: '/people/137427-denis-villeneuve' },
    ]);
    expect(credits.writers.map((person) => person.href)).toEqual([
      '/people/137427-denis-villeneuve',
      '/people/79-jon-spaihts',
    ]);
  });

  it('asks crawlers not to follow links to stub person pages', () => {
    const credits = toCredits({
      cast: [castMember({ isStub: true }), castMember({ personId: 'tmdb:2', isStub: false })],
      crew: [crewMember({ isStub: true })],
    });

    expect(credits.cast.map((member) => member.rel)).toEqual(['nofollow', undefined]);
    expect(credits.directors[0]?.rel).toBe('nofollow');
  });

  it('shows the first role of a cast member without notes and counts the others', () => {
    const credits = toCredits({
      cast: [
        castMember({ character: 'Пол Атрід (voice) / Квізац Хадерах' }),
        castMember({ personId: 'tmdb:2', character: '(uncredited)' }),
      ],
      crew: [],
    });

    expect(credits.cast.map((member) => member.role)).toEqual([
      { role: 'Пол Атрід', moreCount: 1 },
      undefined,
    ]);
  });

  it('keeps two crew members who share a name apart', () => {
    const credits = toCredits({
      cast: [],
      crew: [crewMember({}), crewMember({ personId: 'tmdb:5', slug: 'denis-villeneuve' })],
    });

    expect(credits.directors.map((person) => person.id)).toEqual(['tmdb:137427', 'tmdb:5']);
  });
});

describe('warnAboutUnlinkedPeople', () => {
  it('logs every id it could not link in one line', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const credits = toCredits({
      cast: [castMember({ personId: 'imdb:nm1' }), castMember({ personId: 'imdb:nm2', order: 1 })],
      crew: [crewMember({ personId: 'imdb:nm1' })],
    });

    warnAboutUnlinkedPeople(credits);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('not tmdb:<id>'), {
      personIds: ['imdb:nm1', 'imdb:nm2'],
    });
    warn.mockRestore();
  });

  it('logs nothing when every person has a page', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    warnAboutUnlinkedPeople(toCredits({ cast: [castMember({})], crew: [crewMember({})] }));

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
