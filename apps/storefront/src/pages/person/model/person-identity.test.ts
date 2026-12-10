import { personFixture } from './person-fixtures.testing';
import { personBio } from './person-identity';

describe('personBio', () => {
  it('marks only a known foreign language', () => {
    expect(personBio(personFixture({ biographyLanguage: 'en' }))?.foreignLanguage).toBe('en');
    expect(personBio(personFixture({ biographyLanguage: 'uk' }))?.foreignLanguage).toBeUndefined();
    expect(personBio(personFixture({ biographyLanguage: null }))?.foreignLanguage).toBeUndefined();
  });

  it('has no bio without text', () => {
    expect(personBio(personFixture({ biography: '  ' }))).toBeUndefined();
  });
});
