import { act, renderHook } from '@testing-library/react';
import type { Season } from '@/entities/episode';
import { forgetPublishedValues, rememberPublishedValues } from '@/entities/fix';
import { useSeasonsWithPublishedTitles } from './seasons-with-published-titles';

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

describe('episode titles in a list of seasons', () => {
  afterEach(() => act(() => forgetPublishedValues()));

  const shownSeasons = (seasons: Season[] | undefined, mediaItemId = 'show') =>
    renderHook(() => useSeasonsWithPublishedTitles(mediaItemId, seasons)).result.current;
  const publishPilot = (text: string | null, replaced: (string | null)[]) =>
    act(() => rememberPublishedValues(PILOT, [{ field: 'episode.title', value: text, replaced }]));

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
