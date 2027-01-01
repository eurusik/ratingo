import { MediaType } from '@/common/enums/media-type.enum';

import { TitleStillsBackfillPipeline } from './title-stills-backfill.pipeline';

const NOW = new Date('2027-01-10T02:45:00Z');
const MOVIE = { mediaItemId: 'm-1', tmdbId: 27205, type: MediaType.MOVIE };
const SHOW = { mediaItemId: 's-1', tmdbId: 27205, type: MediaType.SHOW };
const STILL = { path: '/still.jpg', width: 3840, height: 2160, episode: null };
const EPISODE_STILL = {
  path: '/episode.jpg',
  width: null,
  height: null,
  episode: { seasonNumber: 1, number: 1 },
};

function build() {
  const titleStills = {
    findTitlesToCheck: jest.fn().mockResolvedValue([MOVIE, SHOW]),
    save: jest.fn().mockResolvedValue(undefined),
  };
  const queue = { addBulk: jest.fn().mockResolvedValue([]) };
  const images = { getMovieStills: jest.fn().mockResolvedValue([STILL]) };
  const showStills = { fetch: jest.fn().mockResolvedValue([EPISODE_STILL]) };
  const pipeline = new TitleStillsBackfillPipeline(
    titleStills as never,
    queue as never,
    { images } as never,
    showStills as never,
    { now: () => NOW },
  );
  return { titleStills, queue, images, showStills, pipeline };
}

describe('TitleStillsBackfillPipeline', () => {
  it('queues titles nobody checked for half a year, behind every other job', async () => {
    const { titleStills, queue, pipeline } = build();

    await pipeline.dispatch();

    expect(titleStills.findTitlesToCheck).toHaveBeenCalledWith(
      new Date('2026-07-14T02:45:00Z'),
      20_000,
    );
    expect(queue.addBulk.mock.calls[0][0]).toEqual([
      {
        name: 'backfill-title-stills-item',
        data: MOVIE,
        opts: { jobId: 'backfill-title-stills_movie_27205_20270110', priority: 10 },
      },
      expect.objectContaining({
        data: SHOW,
        opts: { jobId: 'backfill-title-stills_show_27205_20270110', priority: 10 },
      }),
    ]);
  });

  it('queues nothing when every title is checked', async () => {
    const { titleStills, queue, pipeline } = build();
    titleStills.findTitlesToCheck.mockResolvedValue([]);

    await pipeline.dispatch();

    expect(queue.addBulk).not.toHaveBeenCalled();
  });

  it('takes pictures of a movie and episode stills of a show', async () => {
    const { titleStills, images, showStills, pipeline } = build();

    await pipeline.processItem(MOVIE);
    await pipeline.processItem(SHOW);

    expect(images.getMovieStills).toHaveBeenCalledTimes(1);
    expect(images.getMovieStills).toHaveBeenCalledWith(27205);
    expect(showStills.fetch).toHaveBeenCalledWith(27205);
    expect(titleStills.save).toHaveBeenNthCalledWith(1, MOVIE, [STILL], NOW);
    expect(titleStills.save).toHaveBeenNthCalledWith(2, SHOW, [EPISODE_STILL], NOW);
  });

  it('saves an empty list when TMDB has nothing, so the title is not asked every night', async () => {
    const { titleStills, showStills, pipeline } = build();
    showStills.fetch.mockResolvedValue([]);

    await pipeline.processItem(SHOW);

    expect(titleStills.save).toHaveBeenCalledWith(SHOW, [], NOW);
  });

  it('saves nothing when TMDB fails, so the job runs again', async () => {
    const { titleStills, images, showStills, pipeline } = build();
    images.getMovieStills.mockRejectedValue(new Error('TMDB is down'));
    showStills.fetch.mockRejectedValue(new Error('TMDB is down'));

    await expect(pipeline.processItem(MOVIE)).rejects.toThrow('TMDB is down');
    await expect(pipeline.processItem(SHOW)).rejects.toThrow('TMDB is down');
    expect(titleStills.save).not.toHaveBeenCalled();
  });
});
