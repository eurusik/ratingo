import type { FixContext, TextFixField } from '@/shared/api';
import { fieldsEditedWith, titleTextSummary } from './title-texts';

const contextWith = (texts: Partial<Record<TextFixField, string | null>>): FixContext => ({
  anchor: null,
  pictures: [],
  trailerCount: null,
  facts: [],
  usCertification: null,
  texts: Object.entries(texts).map(([field, text]) => ({
    field: field as TextFixField,
    text,
    sourceText: text,
    isOurs: false,
    canClear: false,
    maxLength: 150,
    changedBy: null,
  })),
});

describe('the texts of a title in the list of what can be fixed', () => {
  it.each([
    ['Ведмідь', 'The Bear', null, 'Ведмідь, The Bear'],
    ['Твоє імʼя', '君の名は。', 'Your Name.', 'Твоє імʼя, Your Name.'],
    ['Захар Беркут', 'Захар Беркут', 'The Rising Hawk', 'Захар Беркут'],
  ])('sums up «%s» with the second name that the page shows', (title, original, english, line) => {
    const context = contextWith({
      'media.title': title,
      'media.originalTitle': original,
      'media.englishTitle': english,
    });

    expect(titleTextSummary('media.title', context, 'uk')).toBe(line);
  });

  it('has nothing to sum up when the text is missing', () => {
    expect(titleTextSummary('media.overview', contextWith({}), 'uk')).toBeNull();
  });

  it('edits the description alone and the title with its readable second name', () => {
    const readable = contextWith({ 'media.originalTitle': 'The Bear' });
    const unreadable = contextWith({ 'media.originalTitle': '君の名は。' });

    expect(fieldsEditedWith('media.overview', readable, 'uk')).toEqual(['media.overview']);
    expect(fieldsEditedWith('media.title', readable, 'uk')).toEqual([
      'media.title',
      'media.originalTitle',
    ]);
    expect(fieldsEditedWith('media.title', unreadable, 'uk')).toEqual([
      'media.title',
      'media.englishTitle',
    ]);
  });
});
