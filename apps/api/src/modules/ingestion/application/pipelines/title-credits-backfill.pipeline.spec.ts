import { TitleCreditsBackfillPipeline } from './title-credits-backfill.pipeline';

function build(pendingRefreshes: number, titlesWithoutCredits: string[] = ['m-2', 'm-1']) {
  const titles = { findTitlesWithoutCredits: jest.fn().mockResolvedValue(titlesWithoutCredits) };
  const jobs = {
    enqueueRefreshes: jest.fn().mockResolvedValue(undefined),
    countPendingRefreshes: jest.fn().mockResolvedValue(pendingRefreshes),
  };
  return {
    titles,
    jobs,
    pipeline: new TitleCreditsBackfillPipeline(titles as never, jobs as never),
  };
}

describe('TitleCreditsBackfillPipeline', () => {
  it('queues up to the run cap of titles without credits, in the order the repository gives', async () => {
    const { titles, jobs, pipeline } = build(0);

    await expect(pipeline.dispatch()).resolves.toEqual({ titlesQueued: 2, pendingRefreshes: 0 });
    expect(titles.findTitlesWithoutCredits).toHaveBeenCalledWith(20_000);
    expect(jobs.enqueueRefreshes).toHaveBeenCalledWith(['m-2', 'm-1']);
  });

  it('counts zero when every title already has credits', async () => {
    const { pipeline } = build(0, []);

    await expect(pipeline.dispatch()).resolves.toEqual({ titlesQueued: 0, pendingRefreshes: 0 });
  });

  it('skips the night while the previous sweep is still draining', async () => {
    const { titles, jobs, pipeline } = build(12_000);

    await expect(pipeline.dispatch()).resolves.toEqual({
      titlesQueued: 0,
      pendingRefreshes: 12_000,
    });
    expect(titles.findTitlesWithoutCredits).not.toHaveBeenCalled();
    expect(jobs.enqueueRefreshes).not.toHaveBeenCalled();
  });
});
