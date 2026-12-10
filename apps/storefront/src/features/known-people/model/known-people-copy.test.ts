import { getDictionary } from '@/shared/i18n';
import { inLibraryNote, knownFacesLabel } from './known-people-copy';

const uk = getDictionary('uk').knownPeople;
const en = getDictionary('en').knownPeople;

describe('knownFacesLabel', () => {
  it.each([
    [1, '1 знайоме обличчя'],
    [3, '3 знайомі обличчя'],
    [5, '5 знайомих облич'],
    [21, '21 знайоме обличчя'],
  ])('names %i familiar faces in Ukrainian', (count, label) => {
    expect(knownFacesLabel(count, uk, 'uk')).toBe(label);
  });

  it.each([
    [1, '1 familiar face'],
    [2, '2 familiar faces'],
  ])('names %i familiar faces in English', (count, label) => {
    expect(knownFacesLabel(count, en, 'en')).toBe(label);
  });
});

describe('inLibraryNote', () => {
  it('quotes each title and joins them', () => {
    expect(inLibraryNote(['Маленькі жінки', 'Дюна'], uk)).toBe(
      'Є в тайтлах твоєї бібліотеки: «Маленькі жінки», «Дюна»',
    );
  });

  it('uses English quotes in English', () => {
    expect(inLibraryNote(['Dune'], en)).toBe('In titles from your library: “Dune”');
  });
});
