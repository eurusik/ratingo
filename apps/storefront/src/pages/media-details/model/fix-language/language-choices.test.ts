import { getDictionary } from '@/shared/i18n';
import { findLanguages, languageChoices } from './language-choices';

const dict = getDictionary('uk');
const choicesFor = (originalLanguage: string | null, blockedLanguages: string[] = ['ru']) =>
  languageChoices({ originalLanguage, blockedLanguages }, 'trailer', dict, 'uk');
const codes = (choices: readonly { language: string }[]) => choices.map(({ language }) => language);

describe('languageChoices', () => {
  it('starts with the languages that a trailer usually has', () => {
    expect(codes(choicesFor('ja').frequent)).toEqual(['uk', 'ja', 'en', 'zxx']);
  });

  it.each(['en', 'uk', null])('repeats no language when the original is %s', (original) => {
    const { frequent, all } = choicesFor(original);
    const every = codes([...frequent, ...all]);
    expect(codes(frequent)).toEqual(['uk', 'en', 'zxx']);
    expect(new Set(every).size).toBe(every.length);
  });

  it('offers a rare original language too', () => {
    expect(codes(choicesFor('wo').frequent)).toContain('wo');
  });

  it('never offers a blocked language, also when it is the original one', () => {
    const { frequent, all } = choicesFor('ru');
    expect(codes([...frequent, ...all])).not.toContain('ru');
  });

  it('names a picture without words in its own way', () => {
    const { frequent } = languageChoices(
      { originalLanguage: 'en', blockedLanguages: [] },
      'picture',
      dict,
      'uk',
    );
    expect(frequent.at(-1)).toEqual({ language: 'zxx', name: 'Без тексту' });
  });

  it('blocks nothing by itself', () => {
    expect(codes(choicesFor('ja', []).all)).toContain('ru');
  });

  it('sorts by name and ends with another language', () => {
    const { all } = choicesFor('ja');
    const names = all.slice(0, -1).map(({ name }) => name);
    expect(names).toEqual([...names].sort(new Intl.Collator('uk').compare));
    expect(all.at(-1)).toEqual({ language: 'und', name: 'Інша мова' });
  });
});

describe('findLanguages', () => {
  it('ignores case and spaces around', () => {
    expect(codes(findLanguages(choicesFor('ja'), '  НІМ '))).toEqual(['de']);
  });

  it('finds nothing for an unknown word', () => {
    expect(findLanguages(choicesFor('ja'), 'клінгонська')).toEqual([]);
  });
});
