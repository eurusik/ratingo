import { type ExternalMediaEntry, mergeDuplicateEntries } from './external-media-entry';

const entry = (episodes: ExternalMediaEntry['episodes']): ExternalMediaEntry => ({
  state: 'watching',
  episodes,
});

describe('mergeDuplicateEntries', () => {
  it('unions the episodes of both entries without duplicates', () => {
    const merged = mergeDuplicateEntries(
      entry([{ season: 1, episode: 1 }]),
      entry([
        { season: 1, episode: 1 },
        { season: 1, episode: 2 },
      ]),
    );
    expect(merged.episodes).toEqual([
      { season: 1, episode: 1 },
      { season: 1, episode: 2 },
    ]);
  });

  it('keeps a known watch time when the duplicate row has none', () => {
    const merged = mergeDuplicateEntries(
      entry([{ season: 1, episode: 1, watchedAt: '2024-05-02T20:00:00.000Z' }]),
      entry([{ season: 1, episode: 1 }]),
    );
    expect(merged.episodes).toEqual([
      { season: 1, episode: 1, watchedAt: '2024-05-02T20:00:00.000Z' },
    ]);
  });

  it('leaves episodes undefined when neither entry has any', () => {
    expect(mergeDuplicateEntries(entry(undefined), entry(undefined)).episodes).toBeUndefined();
  });
});
