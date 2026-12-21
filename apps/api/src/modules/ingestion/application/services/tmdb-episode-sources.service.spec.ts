import { Test } from '@nestjs/testing';

import { TmdbAdapter } from '@/modules/tmdb/public';

import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

describe('TmdbEpisodeSourcesService', () => {
  let service: TmdbEpisodeSourcesService;
  let getSeasonsEpisodes: jest.Mock;

  const episodes = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ number: index + 1, title: 'Серія' }));

  beforeEach(async () => {
    getSeasonsEpisodes = jest.fn();
    const module = await Test.createTestingModule({
      providers: [
        TmdbEpisodeSourcesService,
        { provide: TmdbAdapter, useValue: { getSeasonsEpisodes } },
      ],
    }).compile();
    service = module.get(TmdbEpisodeSourcesService);
  });

  describe('fetchLocalized', () => {
    it('requests only our regular seasons', async () => {
      getSeasonsEpisodes.mockResolvedValue({
        episodesBySeason: new Map([[1, episodes(2)]]),
        failedSeasons: [],
        listedSeasons: [0, 1],
      });

      const fetched = await service.fetchLocalized(1399, [0, 1]);

      expect(getSeasonsEpisodes).toHaveBeenCalledTimes(1);
      expect(getSeasonsEpisodes).toHaveBeenCalledWith(1399, [1]);
      expect(fetched.episodes.get(1)).toHaveLength(2);
      expect(fetched.failedSeasons).toEqual([]);
    });

    it('fetches seasons TMDB lists that we did not request in a second call', async () => {
      const first = new Map([[1, episodes(2)]]);
      const rest = new Map([[2, episodes(3)]]);
      getSeasonsEpisodes
        .mockResolvedValueOnce({
          episodesBySeason: first,
          failedSeasons: [],
          listedSeasons: [0, 1, 2],
        })
        .mockResolvedValueOnce({ episodesBySeason: rest, failedSeasons: [], listedSeasons: [] });

      const fetched = await service.fetchLocalized(387, [1]);

      expect(getSeasonsEpisodes).toHaveBeenNthCalledWith(1, 387, [1]);
      expect(getSeasonsEpisodes).toHaveBeenNthCalledWith(2, 387, [2]);
      expect([...fetched.episodes.keys()]).toEqual([1, 2]);
    });

    it('merges failed seasons of both calls', async () => {
      getSeasonsEpisodes
        .mockResolvedValueOnce({
          episodesBySeason: new Map(),
          failedSeasons: [1],
          listedSeasons: [1, 2],
        })
        .mockResolvedValueOnce({
          episodesBySeason: new Map(),
          failedSeasons: [2],
          listedSeasons: [],
        });

      const fetched = await service.fetchLocalized(387, [1]);

      expect(fetched.failedSeasons).toEqual([1, 2]);
    });
  });

  describe('fetchEnglish', () => {
    it('requests regular seasons in English', async () => {
      const english = new Map([[3, episodes(40)]]);
      getSeasonsEpisodes.mockResolvedValue({
        episodesBySeason: english,
        failedSeasons: [5],
        listedSeasons: [],
      });

      const fetched = await service.fetchEnglish(387, [0, 3, 5]);

      expect(getSeasonsEpisodes).toHaveBeenCalledWith(387, [3, 5], 'en-US');
      expect(fetched.episodes).toBe(english);
      expect(fetched.failedSeasons).toEqual([5]);
    });

    it('skips the request when there are no regular seasons', async () => {
      const fetched = await service.fetchEnglish(387, [0]);

      expect(getSeasonsEpisodes).not.toHaveBeenCalled();
      expect(fetched.episodes.size).toBe(0);
      expect(fetched.failedSeasons).toEqual([]);
    });
  });
});
