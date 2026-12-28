import { act, renderHook } from '@testing-library/react';
import type { Season } from '@/entities/episode';
import {
  forgetPublishedTexts,
  rememberPublishedTexts,
  usePublishedText,
  useSeasonsWithPublishedTitles,
} from './published-texts';

const MOVIE = { mediaItemId: 'movie' };
const PILOT = { mediaItemId: 'show', episode: { seasonNumber: 1, episodeNumber: 1 } };
const SEASONS: Season[] = [
  {
    number: 1,
    episodes: [
      { seasonNumber: 1, number: 1, title: 'Pilot' },
      { seasonNumber: 1, number: 2, title: 'Second' },
    ],
  },
];

const publishTitle = (text: string | null, replaced: (string | null)[]) =>
  act(() => rememberPublishedTexts(MOVIE, [{ field: 'media.title', text, replaced }]));
const shownTitle = (pageText: string | undefined) =>
  renderHook(() => usePublishedText(MOVIE, 'media.title', pageText)).result.current;

describe('texts published from this device', () => {
  afterEach(() => act(() => forgetPublishedTexts()));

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
      usePublishedText({ mediaItemId: 'other' }, 'media.title', 'Стара назва'),
    );
    const overview = renderHook(() => usePublishedText(MOVIE, 'media.overview', 'Стара назва'));
    expect(other.result.current).toBe('Стара назва');
    expect(overview.result.current).toBe('Стара назва');
  });
});

describe('episode titles in a list of seasons', () => {
  afterEach(() => act(() => forgetPublishedTexts()));

  const shownSeasons = (seasons: Season[] | undefined, mediaItemId = 'show') =>
    renderHook(() => useSeasonsWithPublishedTitles(mediaItemId, seasons)).result.current;
  const publishPilot = (text: string | null, replaced: (string | null)[]) =>
    act(() => rememberPublishedTexts(PILOT, [{ field: 'episode.title', text, replaced }]));

  it('changes only the fixed episode', () => {
    publishPilot('Пілот', ['Pilot']);

    const [season] = shownSeasons(SEASONS) ?? [];
    expect(season?.episodes.map(({ title }) => title)).toEqual(['Пілот', 'Second']);
    expect(season?.episodes[1]).toBe(SEASONS[0]?.episodes[1]);
  });

  it('keeps the same list when nothing of this show was fixed', () => {
    publishPilot('Пілот', ['Pilot']);

    expect(shownSeasons(SEASONS, 'another-show')).toBe(SEASONS);
    expect(shownSeasons(undefined)).toBeUndefined();
  });

  it('names an episode that the page shows without a title because the source said «TBA»', () => {
    publishPilot('Пілот', ['TBA']);
    const untitled = [{ number: 1, episodes: [{ seasonNumber: 1, number: 1 }] }];

    expect(shownSeasons(untitled)?.[0]?.episodes[0]?.title).toBe('Пілот');
  });
});
