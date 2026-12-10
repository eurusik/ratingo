import fc from 'fast-check';
import {
  findSearchMatch,
  toSearchQuery,
  toSearchableText,
  type TextRange,
} from './transliterated-search';

function matchIn(text: string, query: string): TextRange | null {
  const searchQuery = toSearchQuery(query);
  if (!searchQuery) throw new Error(`"${query}" is not a search query`);
  return findSearchMatch(toSearchableText(text), searchQuery);
}

function matchedText(text: string, query: string): string | null {
  const range = matchIn(text, query);
  return range ? text.slice(range.start, range.end) : null;
}

const SEARCH_CHARS = [...'abcdeghijkostuxyzаеиіїйлнопстчшщьюяАЛПJ -’'];

const searchText = fc
  .array(fc.constantFrom(...SEARCH_CHARS), { maxLength: 24 })
  .map((chars) => chars.join(''));

describe('transliterated search', () => {
  it('finds a Latin name from Ukrainian letters', () => {
    expect(matchedText('Alia Atreides', 'алія')).toBe('Alia');
    expect(matchedText('Paul Atreides', 'пол')).toBe('Paul');
    expect(matchedText('Josh Brolin', 'джош')).toBe('Josh');
    expect(matchedText('Rebecca Ferguson', 'ребекка')).toBe('Rebecca');
    expect(matchedText('Rachel Green', 'рейчел')).toBe('Rachel');
  });

  it('finds a Ukrainian name from Latin letters', () => {
    expect(matchedText('Алія Атрейдес', 'alia')).toBe('Алія');
    expect(matchedText('Джессіка', 'Jessica')).toBe('Джессіка');
    expect(matchedText('Ґрейґ Фрейзер', 'greig')).toBe('Ґрейґ');
    expect(matchedText('Аня Тейлор-Джой', 'taylor')).toBe('Тейлор');
    expect(matchedText('Михайло', 'Mykhailo')).toBe('Михайло');
  });

  it('ignores case, accents, apostrophes and hyphens', () => {
    expect(matchedText('Timothée Chalamet', 'TIMOTHEE')).toBe('Timothée');
    expect(matchedText('Хав’єр Бардем', 'хавєр')).toBe('Хав’єр');
    expect(matchedText('Анья Тейлор-Джой', 'тейлор джой')).toBe('Тейлор-Джой');
  });

  it('prefers the plain match while the query is still being typed', () => {
    expect(matchedText('Josh Brolin', 'jos')).toBe('Jos');
  });

  it('finds nothing when the letters differ', () => {
    expect(matchIn('Paul Atreides', 'мерседес')).toBeNull();
  });

  it('treats an empty or punctuation-only query as no query', () => {
    expect(toSearchQuery('   ')).toBeNull();
    expect(toSearchQuery(' - ')).toBeNull();
  });

  it('always finds a piece of the text in that text, inside its bounds', () => {
    fc.assert(
      fc.property(searchText, fc.nat(), fc.nat(), (text, from, length) => {
        const start = from % (text.length + 1);
        const piece = text.slice(start, start + length);
        const query = toSearchQuery(piece);
        fc.pre(query !== null);
        const range = findSearchMatch(toSearchableText(text), query);
        expect(range).not.toBeNull();
        expect(range!.start).toBeGreaterThanOrEqual(0);
        expect(range!.end).toBeLessThanOrEqual(text.length);
        expect(range!.start).toBeLessThan(range!.end);
      }),
    );
  });

  it('matches the same way whatever the letter case', () => {
    fc.assert(
      fc.property(searchText, searchText, (text, query) => {
        const lower = toSearchQuery(query.toLocaleLowerCase());
        const upper = toSearchQuery(query.toLocaleUpperCase());
        fc.pre(lower !== null && upper !== null);
        const searchable = toSearchableText(text);
        expect(findSearchMatch(searchable, upper)).toEqual(findSearchMatch(searchable, lower));
      }),
    );
  });
});
