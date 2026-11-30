import en from './locales/en.json';
import uk from './locales/uk.json';

const keyPaths = (value: unknown, prefix = ''): string[] =>
  typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, child]) => keyPaths(child, `${prefix}${key}.`))
    : [prefix.slice(0, -1)];

describe('setup dictionaries', () => {
  it('have the same keys in Ukrainian and English', () => {
    expect(keyPaths(en).sort()).toEqual(keyPaths(uk).sort());
  });

  it('have no empty strings', () => {
    for (const dictionary of [uk, en]) {
      expect(JSON.stringify(dictionary)).not.toMatch(/:\s*""/);
    }
  });
});
