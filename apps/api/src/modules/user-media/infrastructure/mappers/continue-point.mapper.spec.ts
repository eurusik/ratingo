import { toContinuePoint } from './continue-point.mapper';

const row = {
  season: 1,
  episode: 3,
  episodeId: 'episode-3',
  airDate: '2027-01-03T12:00:00Z',
  airDateDayOnly: true,
};

describe('toContinuePoint', () => {
  it('opens a day-only episode at midnight in Kyiv and drops the storage mark', () => {
    expect(toContinuePoint(row)).toEqual({
      season: 1,
      episode: 3,
      episodeId: 'episode-3',
      airDate: '2027-01-03T12:00:00Z',
      airedFrom: '2027-01-02T22:00:00.000Z',
    });
  });

  it('keeps an undated episode undated', () => {
    expect(toContinuePoint({ ...row, airDate: null })).toMatchObject({
      airDate: null,
      airedFrom: null,
    });
  });

  it('has no point for a show without a next episode', () => {
    expect(toContinuePoint(null)).toBeNull();
  });
});
