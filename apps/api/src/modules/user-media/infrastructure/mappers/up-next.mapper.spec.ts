import { MediaType } from '@/common/enums/media-type.enum';

import { toUpNextCandidate, type UpNextRow } from './up-next.mapper';

const row: UpNextRow = {
  media_item_id: 'media-1',
  title: 'Show',
  slug: 'show',
  poster_path: null,
  episode_id: 'episode-1',
  season_number: 2,
  episode_number: 5,
  air_date_ms: '1792077960000',
  air_date_day_only: false,
  remaining_aired: 3,
  next_air_date_ms: null,
  is_season_finale: true,
  rewatch: null,
  last_watched_at_ms: '1792000000000',
};

describe('toUpNextCandidate', () => {
  it('maps epoch milliseconds to dates and keeps nulls as unknown', () => {
    expect(toUpNextCandidate(row)).toEqual({
      mediaSummary: {
        id: 'media-1',
        type: MediaType.SHOW,
        title: 'Show',
        slug: 'show',
        poster: null,
      },
      episode: {
        id: 'episode-1',
        season: 2,
        episode: 5,
        airDate: new Date(1_792_077_960_000),
        airedFrom: new Date(1_792_077_960_000),
      },
      remainingAired: 3,
      nextAirDate: null,
      rewatch: null,
      isSeasonFinale: true,
      lastWatchedAt: new Date(1_792_000_000_000),
    });
  });

  it('opens a day-only episode at midnight in Kyiv', () => {
    const airDateMs = String(Date.parse('2026-12-25T12:00:00Z'));

    expect(
      toUpNextCandidate({ ...row, air_date_ms: airDateMs, air_date_day_only: true }).episode,
    ).toMatchObject({ airedFrom: new Date('2026-12-24T22:00:00Z') });
  });

  it('keeps an undated episode undated', () => {
    expect(toUpNextCandidate({ ...row, air_date_ms: null }).episode.airDate).toBeNull();
  });
});
