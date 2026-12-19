import { utcDateFromDayId } from '@/common/utils/date.util';

import { featuresOf, StepScorer } from './episode-step-scorer';
import { type AlignableEpisode } from './models/episode-alignment.model';
import { sameShapeSeasonPairs } from './same-shape-seasons';

const day = (iso: string): Date => utcDateFromDayId(iso.replace(/-/g, ''));

function episode(
  season: number,
  number: number,
  title: string | null,
  airDate: string | null,
  runtime: number | null = null,
): AlignableEpisode {
  return { season, number, titles: [title], airDate: airDate ? day(airDate) : null, runtime };
}

function pairsOf(ours: AlignableEpisode[], tmdb: AlignableEpisode[]): [number, number][] {
  const oursFeatures = ours.map(featuresOf);
  const tmdbFeatures = tmdb.map(featuresOf);
  return sameShapeSeasonPairs(
    new StepScorer(oursFeatures, tmdbFeatures),
    oursFeatures,
    tmdbFeatures,
  );
}

function placeholders(
  season: number,
  dates: (string | null)[],
  runtime: number | null = null,
): AlignableEpisode[] {
  return dates.map((date, index) =>
    episode(season, index + 1, `Episode ${index + 1}`, date, runtime),
  );
}

describe('sameShapeSeasonPairs', () => {
  it('pairs a season by number when dates drift apart', () => {
    expect(
      pairsOf(
        placeholders(1, ['2022-10-24', '2022-10-25', '2022-10-26']),
        placeholders(1, ['2022-10-24', '2022-10-31', '2022-11-07']),
      ),
    ).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
  });

  it('pairs only the seasons that have the same shape', () => {
    expect(
      pairsOf(
        [...placeholders(1, [null, null]), ...placeholders(2, [null, null])],
        [...placeholders(1, [null, null, null]), ...placeholders(2, [null, null])],
      ),
    ).toEqual([
      [2, 3],
      [3, 4],
    ]);
  });

  it('skips a season with a single episode', () => {
    expect(pairsOf(placeholders(1, [null]), placeholders(1, [null]))).toEqual([]);
  });

  it('skips a season whose numbers differ', () => {
    expect(
      pairsOf(
        [episode(1, 1, null, null), episode(1, 3, null, null)],
        [episode(1, 1, null, null), episode(1, 2, null, null)],
      ),
    ).toEqual([]);
  });

  it('skips a season whose air dates shift it by one episode', () => {
    expect(
      pairsOf(
        placeholders(1, ['2020-01-01', '2020-01-08', '2020-01-15', '2020-01-22']),
        placeholders(1, ['2019-12-25', '2020-01-01', '2020-01-08', '2020-01-15']),
      ),
    ).toEqual([]);
  });

  it('skips a season whose air dates match another TMDB season', () => {
    expect(
      pairsOf(placeholders(14, ['2023-12-01', '2023-12-08']), [
        ...placeholders(14, ['2021-10-30', '2021-11-06']),
        ...placeholders(15, ['2023-12-01', '2023-12-08']),
      ]),
    ).toEqual([]);
  });

  it('ignores one coincidental air day in another place', () => {
    expect(
      pairsOf(
        placeholders(1, ['2022-10-24', '2022-10-27', '2022-10-31']),
        placeholders(1, ['2022-10-24', '2022-10-31', '2022-11-07']),
      ),
    ).toHaveLength(3);
  });

  it('ignores air days shared by a whole season', () => {
    expect(
      pairsOf(
        placeholders(1, ['2024-01-31', '2024-01-31', '2024-01-31', '2024-01-31']),
        placeholders(1, ['2024-01-31', '2024-02-06', '2024-01-31', '2024-02-06']),
      ),
    ).toHaveLength(4);
  });

  it('skips a season where a title names another episode', () => {
    expect(
      pairsOf(
        [episode(1, 1, 'Скарби Дніпра', null), episode(1, 2, 'Ціна хліба', null)],
        [episode(1, 1, 'Ціна хліба', null), episode(1, 2, 'Скарби Дніпра', null)],
      ),
    ).toEqual([]);
  });

  it('skips a season where a nearly equal title names another episode', () => {
    expect(
      pairsOf(
        [
          episode(1, 1, 'Скарби Дніпра та його острови', null),
          episode(1, 2, 'Справжня ціна хліба', null),
        ],
        [
          episode(1, 1, 'Справжня ціна хлібу', null),
          episode(1, 2, 'Скарби Дніпра і його острови', null),
        ],
      ),
    ).toEqual([]);
  });

  it('skips a season where titles contradict', () => {
    expect(
      pairsOf(
        [
          episode(1, 1, 'Hoy empiezo de nuevo', null),
          episode(1, 2, 'Pena por envenenamientos', null),
        ],
        [
          episode(1, 1, "Today, I'm starting over", null),
          episode(1, 2, 'The Price of Poison', null),
        ],
      ),
    ).toEqual([]);
  });

  it('skips a season where runtimes disagree', () => {
    expect(pairsOf(placeholders(1, [null, null], 90), placeholders(1, [null, null], 30))).toEqual(
      [],
    );
  });

  it('skips a season with a merged TVMaze episode', () => {
    expect(
      pairsOf(
        [episode(1, 1, 'Arnold Saves / Helga Sings', null), episode(1, 2, 'Pilot', null)],
        [episode(1, 1, 'Arnold Saves', null), episode(1, 2, 'Helga Sings', null)],
      ),
    ).toEqual([]);
  });
});
