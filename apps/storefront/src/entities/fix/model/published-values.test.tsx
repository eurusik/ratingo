import { act, renderHook } from '@testing-library/react';
import {
  forgetPublishedValues,
  rememberPublishedValues,
  usePublishedValue,
} from './published-values';

const MOVIE = { mediaItemId: 'movie' };

const publishTitle = (value: string | null, replaced: (string | null)[]) =>
  act(() => rememberPublishedValues(MOVIE, [{ field: 'media.title', value, replaced }]));
const shownTitle = (pageText: string | undefined) =>
  renderHook(() => usePublishedValue(MOVIE, 'media.title', pageText)).result.current;

describe('values published from this device', () => {
  afterEach(() => act(() => forgetPublishedValues()));

  it('shows the new text on a page that still has the old one', () => {
    publishTitle(' Нова назва ', ['Стара назва']);

    expect(shownTitle('Стара назва')).toBe('Нова назва');
  });

  it('believes the page once it has a text nobody replaced here', () => {
    publishTitle('Нова назва', ['Стара назва']);

    expect(shownTitle('Назва від іншого адміна')).toBe('Назва від іншого адміна');
    expect(shownTitle('Нова назва')).toBe('Нова назва');
  });

  it('follows several edits in a row from any of the older texts', () => {
    publishTitle('Друга', ['Перша']);
    publishTitle('Третя', ['Друга']);

    expect(shownTitle('Перша')).toBe('Третя');
    expect(shownTitle('Друга')).toBe('Третя');
  });

  it('returns to the first text after an undo', () => {
    publishTitle('Друга', ['Перша']);
    publishTitle('Перша', ['Друга']);

    expect(shownTitle('Друга')).toBe('Перша');
    expect(shownTitle('Перша')).toBe('Перша');
  });

  it('fills a page without a text and empties one whose text was removed', () => {
    publishTitle('Нова назва', [null]);
    expect(shownTitle(undefined)).toBe('Нова назва');

    publishTitle(null, ['Нова назва']);
    expect(shownTitle('Нова назва')).toBeUndefined();
  });

  it('leaves other titles and fields alone', () => {
    publishTitle('Нова назва', ['Стара назва']);

    const other = renderHook(() =>
      usePublishedValue({ mediaItemId: 'other' }, 'media.title', 'Стара назва'),
    );
    const overview = renderHook(() => usePublishedValue(MOVIE, 'media.overview', 'Стара назва'));
    expect(other.result.current).toBe('Стара назва');
    expect(overview.result.current).toBe('Стара назва');
  });
});
