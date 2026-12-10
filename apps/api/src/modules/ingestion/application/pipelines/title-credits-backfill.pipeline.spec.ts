import { TitleCreditsBackfillPipeline } from './title-credits-backfill.pipeline';

describe('TitleCreditsBackfillPipeline', () => {
  it('queues up to the run cap of titles without credits, in the order the repository gives', async () => {
    const titles = { findTitlesWithoutCredits: jest.fn().mockResolvedValue(['m-2', 'm-1']) };
    const jobs = { enqueueBackfillRefreshes: jest.fn().mockResolvedValue(undefined) };

    const result = await new TitleCreditsBackfillPipeline(
      titles as never,
      jobs as never,
    ).dispatch();

    expect(titles.findTitlesWithoutCredits).toHaveBeenCalledWith(20_000);
    expect(jobs.enqueueBackfillRefreshes).toHaveBeenCalledWith(['m-2', 'm-1']);
    expect(result).toEqual({ titlesQueued: 2 });
  });

  it('counts zero when every title already has credits', async () => {
    const titles = { findTitlesWithoutCredits: jest.fn().mockResolvedValue([]) };
    const jobs = { enqueueBackfillRefreshes: jest.fn().mockResolvedValue(undefined) };

    await expect(
      new TitleCreditsBackfillPipeline(titles as never, jobs as never).dispatch(),
    ).resolves.toEqual({ titlesQueued: 0 });
  });
});
