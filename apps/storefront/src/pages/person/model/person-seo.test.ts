import type { PersonPage } from '@/shared/api';
import { creditFixture, personFixture } from './person-fixtures.testing';
import { personJsonLd, personMetadata } from './person-seo';

describe('personMetadata', () => {
  it('titles the page with the name and the filmography keyword', () => {
    expect(personMetadata(personFixture()).title).toBe('Дені Вільнев: фільмографія');
  });

  it('keeps a long name alone in the title', () => {
    const name = 'Дуже Довге Ім’я Людини Що Не Влізе В Заголовок Пошуку';
    expect(personMetadata(personFixture({ name })).title).toBe(name);
  });

  it('describes with the Ukrainian bio and summarises the data for an English one', () => {
    expect(personMetadata(personFixture()).description).toBe('Франко-канадський режисер.');
    const english = personFixture({ biography: 'Canadian director.', biographyLanguage: 'en' });
    expect(personMetadata(english).description).toBe(
      'Дені Вільнев. Режисура. 25 робіт: 20 фільмів і 5 серіалів.',
    );
  });

  it('points the canonical link at the slugged route', () => {
    expect(personMetadata(personFixture()).alternates?.canonical).toBe(
      '/people/137427-denis-villeneuve',
    );
  });

  it('keeps a stub out of the index and lets a full page inherit the site robots', () => {
    expect(personMetadata(personFixture({ isStub: true })).robots).toEqual({
      index: false,
      follow: true,
    });
    expect(personMetadata(personFixture()).robots).toBeUndefined();
  });
});

describe('a bio of unknown language', () => {
  it('stays out of the description', () => {
    const unknown = personFixture({ biography: 'Somewhere.', biographyLanguage: null });
    const summary = 'Дені Вільнев. Режисура. 25 робіт: 20 фільмів і 5 серіалів.';
    expect(personMetadata(unknown).description).toBe(summary);
    expect(personJsonLd(unknown).description).toBe(summary);
  });
});

describe('the summary of a person without a Ukrainian bio', () => {
  const acting = (title: string, tmdbId: number) =>
    creditFixture({ title, tmdbId, creditGroups: ['acting'], jobs: [] });

  const noBio = (overrides: Partial<PersonPage> = {}) =>
    personFixture({
      biography: null,
      biographyLanguage: null,
      biographySource: null,
      ...overrides,
    });

  const brosnan = (overrides: Partial<PersonPage> = {}) =>
    noBio({
      name: 'Пірс Броснан',
      birthday: '1953-05-16',
      knownForDepartment: 'Acting',
      knownFor: [
        acting('Золоте око', 710),
        creditFixture({ title: 'Режисерська робота', tmdbId: 1 }),
        acting('Томас Краун', 2),
        acting('Мамма Мія!', 3),
        acting('Завтра не помре ніколи', 4),
      ],
      groups: [{ group: 'acting', total: 73, movies: 52, shows: 21, upcoming: 0 }],
      defaultGroup: 'acting',
      ...overrides,
    });

  it('names the main group, three of its best known titles and the counts', () => {
    expect(personMetadata(brosnan()).description).toBe(
      'Пірс Броснан. Акторські ролі: «Золоте око», «Томас Краун», «Мамма Мія!». ' +
        '73 роботи: 52 фільми і 21 серіал.',
    );
  });

  it.each([
    ['directing', 'Режисура'],
    ['writing', 'Сценарії'],
    ['creator', 'Серіали як автор'],
  ] as const)('labels %s work as «%s»', (group, label) => {
    const person = noBio({
      groups: [{ group, total: 3, movies: 2, shows: 1, upcoming: 0 }],
      defaultGroup: group,
    });
    expect(personMetadata(person).description).toBe(
      `Дені Вільнев. ${label}. 3 роботи: 2 фільми і 1 серіал.`,
    );
  });

  it('drops the titles, the shows or the movies when there are none', () => {
    const moviesOnly = noBio({
      groups: [{ group: 'directing', total: 20, movies: 20, shows: 0, upcoming: 0 }],
    });
    const showsOnly = noBio({
      groups: [{ group: 'directing', total: 5, movies: 0, shows: 5, upcoming: 0 }],
    });

    expect(personMetadata(moviesOnly).description).toBe('Дені Вільнев. Режисура. 20 фільмів.');
    expect(personMetadata(showsOnly).description).toBe('Дені Вільнев. Режисура. 5 серіалів.');
  });

  it('gives the years of a person who has died', () => {
    expect(personMetadata(brosnan({ deathday: '2020-01-02' })).description).toBe(
      'Пірс Броснан. Акторські ролі: «Золоте око», «Томас Краун», «Мамма Мія!». ' +
        '73 роботи: 52 фільми і 21 серіал. Роки життя: 1953–2020.',
    );
  });

  it('drops whole titles and then the years to stay within 160 characters', () => {
    const long = 'Назва '.repeat(13).trim();
    const person = brosnan({
      deathday: '2020-01-02',
      knownFor: [acting(long, 1), acting(`${long} 2`, 2), acting(`${long} 3`, 3)],
    });
    const description = personMetadata(person).description ?? '';

    expect(Array.from(description).length).toBeLessThanOrEqual(160);
    expect(description).toBe(
      `Пірс Броснан. Акторські ролі: «${long}». 73 роботи: 52 фільми і 21 серіал.`,
    );
  });

  it('cuts a summary that cannot fit even without titles at a word', () => {
    const name = 'Ім’я '.repeat(40).trim();
    const description = personMetadata(noBio({ name })).description ?? '';

    expect(Array.from(description).length).toBeLessThanOrEqual(160);
    expect(description.endsWith('…')).toBe(true);
  });

  it('keeps the old fallback for a person with no credits', () => {
    const person = noBio({ knownFor: [], groups: [], defaultGroup: null });
    expect(personMetadata(person).description).toMatch(/^Дені Вільнев\. Фільми й серіали/);
    expect(personJsonLd(person).description).toBeUndefined();
  });

  it('puts the same text in the social cards and the JSON-LD', () => {
    const metadata = personMetadata(brosnan());
    expect(metadata.openGraph?.description).toBe(metadata.description);
    expect(metadata.twitter?.description).toBe(metadata.description);
    expect(personJsonLd(brosnan()).description).toBe(metadata.description);
  });

  it('lets a Ukrainian bio win in the JSON-LD too', () => {
    expect(personJsonLd(personFixture()).description).toBe('Франко-канадський режисер.');
  });
});

describe('personJsonLd', () => {
  it('describes a Person with dates and a TMDB link', () => {
    expect(personJsonLd(personFixture({ deathday: '2025-01-16' }))).toMatchObject({
      '@type': 'Person',
      name: 'Дені Вільнев',
      birthDate: '1967-10-03',
      deathDate: '2025-01-16',
      birthPlace: { '@type': 'Place', name: 'Trois-Rivières, Québec, Canada' },
      sameAs: ['https://www.themoviedb.org/person/137427'],
    });
  });

  it('links the Wikipedia article a bio was taken from', () => {
    const articleUrl = 'https://uk.wikipedia.org/wiki/%D0%94%D0%B5%D0%BD%D1%96';
    const person = personFixture({ biographySource: 'wikipedia', biographySourceUrl: articleUrl });

    expect(personJsonLd(person).sameAs).toEqual([
      'https://www.themoviedb.org/person/137427',
      articleUrl,
    ]);
  });
});
