import { personFixture } from './person-fixtures.testing';
import { personJsonLd, personMetadata } from './person-seo';

describe('personMetadata', () => {
  it('titles the page with the name and the filmography keyword', () => {
    expect(personMetadata(personFixture()).title).toBe('Дені Вільнев: фільмографія');
  });

  it('keeps a long name alone in the title', () => {
    const name = 'Дуже Довге Ім’я Людини Що Не Влізе В Заголовок Пошуку';
    expect(personMetadata(personFixture({ name })).title).toBe(name);
  });

  it('describes with the Ukrainian bio and falls back for an English one', () => {
    expect(personMetadata(personFixture()).description).toBe('Франко-канадський режисер.');
    const english = personFixture({ biography: 'Canadian director.', biographyLanguage: 'en' });
    expect(personMetadata(english).description).toMatch(/^Дені Вільнев\. Фільми й серіали/);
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
    expect(personMetadata(unknown).description).toMatch(/^Дені Вільнев\. Фільми й серіали/);
    expect(personJsonLd(unknown).description).toBeUndefined();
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
