import fc from 'fast-check';
import { packSeasons, unpackSeasons } from './packed-seasons';
import type { Season } from './season';

const seasonArbitrary: fc.Arbitrary<Season> = fc.integer({ min: 1, max: 60 }).chain((number) =>
  fc.record(
    {
      number: fc.constant(number),
      name: fc.string(),
      episodes: fc.array(
        fc.record(
          {
            id: fc.uuid(),
            seasonNumber: fc.constant(number),
            number: fc.nat(),
            title: fc.string(),
            originalTitle: fc.string(),
            originalTitleLanguage: fc.constantFrom('en', 'pt'),
            airDate: fc.constant('2024-02-27'),
            airedFrom: fc.constant('2024-02-27T21:00:00.000Z'),
            runtimeMinutes: fc.integer({ min: 1 }),
            rating: fc.double({ min: 0.1, max: 10, noNaN: true }),
            stillPath: fc.string(),
          },
          { requiredKeys: ['seasonNumber', 'number'] },
        ),
      ),
    },
    { requiredKeys: ['number', 'episodes'] },
  ),
);

describe('packed seasons', () => {
  it('come back from the page exactly as they were sent', () => {
    fc.assert(
      fc.property(fc.array(seasonArbitrary), (seasons) => {
        const sent = JSON.parse(JSON.stringify(packSeasons(seasons)));
        expect(unpackSeasons(sent)).toEqual(seasons);
      }),
    );
  });

  it('do not spend bytes on what an episode does not have', () => {
    const [season] = packSeasons([
      {
        number: 1,
        episodes: [
          { id: 'e1', seasonNumber: 1, number: 1, title: undefined, airDate: '2024-02-27' },
          { seasonNumber: 1, number: 2 },
        ],
      },
    ]);

    expect(season.episodes).toEqual([[1, 'e1', null, '2024-02-27'], [2]]);
  });
});
