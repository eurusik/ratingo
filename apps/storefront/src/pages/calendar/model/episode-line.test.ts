import { getDictionary } from '@/shared/i18n';
import { episodeReleaseTime } from './episode-line';

const uk = getDictionary('uk');

describe('episodeReleaseTime', () => {
  it('says the Kyiv clock time of an evening release', () => {
    expect(
      episodeReleaseTime({ airDate: '2026-11-12T19:00:00.000Z', airDateDayOnly: false }, uk, 'uk'),
    ).toBe('О\u00a021:00');
  });

  it('says “morning” for an overnight release', () => {
    expect(
      episodeReleaseTime({ airDate: '2026-11-12T02:00:00.000Z', airDateDayOnly: false }, uk, 'uk'),
    ).toBe('Вранці');
  });

  it('says nothing when only the air day is known, even for a morning instant', () => {
    expect(
      episodeReleaseTime({ airDate: '2026-11-12T03:00:00.000Z', airDateDayOnly: true }, uk, 'uk'),
    ).toBeUndefined();
  });
});
