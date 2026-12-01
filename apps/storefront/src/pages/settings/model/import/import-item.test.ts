import { toImportItemDto } from './import-item';

describe('toImportItemDto', () => {
  it('drops the media kind and trims titles to the API limit', () => {
    const dto = toImportItemDto({
      imdbId: 'tt1',
      state: 'completed',
      kind: 'show',
      title: 'x'.repeat(250),
    });
    expect(dto).toEqual({ imdbId: 'tt1', state: 'completed', title: 'x'.repeat(200) });
  });

  it('sends the original title and media type only for items matched by title', () => {
    expect(
      toImportItemDto({
        state: 'completed',
        rating: 8,
        title: 'Король Талси',
        originalTitle: 'Tulsa King',
        year: 2022,
        kind: 'show',
      }),
    ).toEqual({
      state: 'completed',
      rating: 8,
      title: 'Король Талси',
      originalTitle: 'Tulsa King',
      year: 2022,
      mediaType: 'show',
    });
  });

  it('sends notes and watched episodes along with a title-matched item', () => {
    expect(
      toImportItemDto({
        state: 'watching',
        title: 'Фолаут',
        originalTitle: 'Fallout',
        year: 2024,
        kind: 'show',
        notes: 'Чекаю другий сезон',
        episodes: [{ season: 1, episode: 2 }],
      }),
    ).toEqual({
      state: 'watching',
      title: 'Фолаут',
      originalTitle: 'Fallout',
      year: 2024,
      mediaType: 'show',
      notes: 'Чекаю другий сезон',
      episodes: [{ season: 1, episode: 2 }],
    });
  });
});
