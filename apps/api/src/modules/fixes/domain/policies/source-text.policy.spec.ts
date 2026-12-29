import { FixField } from '../constants/fix.constants';

import { readSourceText, takeOffOurText } from './source-text.policy';

const ours = { field: FixField.EPISODE_OVERVIEW, value: 'Наше', sourceValue: 'Source' };

describe('takeOffOurText', () => {
  it('shows the text of the source instead of ours', () => {
    expect(takeOffOurText(ours, 'Наше')).toEqual({
      text: 'Source',
      sourceValue: 'Source',
      isDrifted: false,
    });
  });

  it('leaves an empty text where the source never had one', () => {
    expect(takeOffOurText({ ...ours, sourceValue: null }, 'Наше').text).toBeNull();
  });

  it('keeps our title where the source never had one, because a title is required', () => {
    const title = { field: FixField.MEDIA_TITLE, value: 'Наше', sourceValue: null };

    expect(takeOffOurText(title, 'Наше').text).toBe('Наше');
  });

  it('takes a text written past the guard as a new source text', () => {
    expect(takeOffOurText(ours, 'Other')).toEqual({
      text: 'Other',
      sourceValue: 'Other',
      isDrifted: true,
    });
  });

  it.each([null, ' '])('does not forget the source text because of the empty %p', (stored) => {
    expect(takeOffOurText(ours, stored)).toMatchObject({ sourceValue: 'Source', isDrifted: true });
  });
});

describe('readSourceText', () => {
  it.each([
    ['nothing came', null, 'Source', false, false],
    ['only spaces came', '  ', 'Source', false, false],
    ['the same came', 'Source', 'Source', false, false],
    ['a new foreign text came', 'New', 'New', true, false],
    ['a new Ukrainian text came', 'Новий опис', 'Новий опис', true, true],
    ['the source now says the same as we do', 'Наше', 'Наше', true, false],
  ])('when %s', (_, incoming, sourceValue, isChanged, isNoteworthy) => {
    expect(readSourceText(ours, incoming)).toEqual({ sourceValue, isChanged, isNoteworthy });
  });
});
