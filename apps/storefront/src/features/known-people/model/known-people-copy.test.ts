import { getDictionary } from '@/shared/i18n';
import { inLibraryNote } from './known-people-copy';

const uk = getDictionary('uk').knownPeople;
const en = getDictionary('en').knownPeople;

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
