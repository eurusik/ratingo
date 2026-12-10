import { personFixture } from './person-fixtures.testing';
import { personBio } from './person-identity';

const ARTICLE_URL = 'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81';

describe('personBio', () => {
  it('marks only a known foreign language', () => {
    expect(personBio(personFixture({ biographyLanguage: 'en' }))?.foreignLanguage).toBe('en');
    expect(personBio(personFixture({ biographyLanguage: 'uk' }))?.foreignLanguage).toBeUndefined();
    expect(personBio(personFixture({ biographyLanguage: null }))?.foreignLanguage).toBeUndefined();
  });

  it('links the article only for a Wikipedia bio', () => {
    expect(
      personBio(personFixture({ biographySource: 'wikipedia', biographySourceUrl: ARTICLE_URL }))
        ?.wikipediaUrl,
    ).toBe(ARTICLE_URL);
    expect(
      personBio(personFixture({ biographySource: 'tmdb', biographySourceUrl: ARTICLE_URL }))
        ?.wikipediaUrl,
    ).toBeUndefined();
    expect(
      personBio(personFixture({ biographySource: 'wikipedia', biographySourceUrl: null }))
        ?.wikipediaUrl,
    ).toBeUndefined();
  });

  it('has no bio without text', () => {
    expect(personBio(personFixture({ biography: '  ' }))).toBeUndefined();
  });
});
