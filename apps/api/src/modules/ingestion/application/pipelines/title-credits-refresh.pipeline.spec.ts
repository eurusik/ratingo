import { MediaType } from '@/common/enums/media-type.enum';
import { TitleCreditsRefreshedEvent } from '@/modules/ingestion/domain/events/title-credits-refreshed.event';
import { type TitleCreditsRefreshTarget } from '@/modules/ingestion/domain/repositories/title-credits-refresh.repository.interface';
import { type FullCredits } from '@/modules/shared/contracts';

import { TitleCreditsRefreshPipeline } from './title-credits-refresh.pipeline';

const target: TitleCreditsRefreshTarget = {
  mediaItemId: 'media-1',
  tmdbId: 1396,
  type: MediaType.SHOW,
  fullCreditsStored: false,
};

const credits: FullCredits = {
  cast: [
    {
      personTmdbId: 17419,
      name: 'Bryan Cranston',
      originalName: null,
      profilePath: null,
      characters: ['Walter White'],
      billingOrder: 0,
      episodeCount: 62,
    },
  ],
  crew: null,
};

function build(found: TitleCreditsRefreshTarget | null, fetched: FullCredits | null = credits) {
  const titles = { findTarget: jest.fn().mockResolvedValue(found) };
  const mediaCredits = { store: jest.fn().mockResolvedValue(undefined) };
  const tmdb = { getFullCredits: jest.fn().mockResolvedValue(fetched) };
  const events = { emitAsync: jest.fn().mockResolvedValue([]) };
  const pipeline = new TitleCreditsRefreshPipeline(
    titles as never,
    mediaCredits as never,
    tmdb as never,
    events as never,
  );
  return { pipeline, titles, mediaCredits, tmdb, events };
}

describe('TitleCreditsRefreshPipeline', () => {
  it('stores the fetched credits and announces them for the people stubs', async () => {
    const { pipeline, mediaCredits, tmdb, events } = build(target);

    const result = await pipeline.refresh('media-1');

    expect(tmdb.getFullCredits).toHaveBeenCalledWith(1396, MediaType.SHOW);
    expect(mediaCredits.store).toHaveBeenCalledWith('media-1', credits);
    expect(events.emitAsync).toHaveBeenCalledWith(
      TitleCreditsRefreshedEvent.eventName,
      new TitleCreditsRefreshedEvent('media-1'),
    );
    expect(result).toEqual({ outcome: 'stored', castRows: 1, crewRows: 0 });
  });

  it('calls TMDB for nothing when the credits are already stored', async () => {
    const { pipeline, tmdb, mediaCredits } = build({ ...target, fullCreditsStored: true });

    await expect(pipeline.refresh('media-1')).resolves.toMatchObject({
      outcome: 'already_stored',
    });
    expect(tmdb.getFullCredits).not.toHaveBeenCalled();
    expect(mediaCredits.store).not.toHaveBeenCalled();
  });

  it('calls TMDB for nothing when the title is gone from the catalog', async () => {
    const { pipeline, tmdb } = build(null);

    await expect(pipeline.refresh('media-1')).resolves.toMatchObject({ outcome: 'title_gone' });
    expect(tmdb.getFullCredits).not.toHaveBeenCalled();
  });

  it.each([
    [null, 'not_on_tmdb'],
    [{ cast: null, crew: null }, 'no_credits'],
  ])('stores and announces nothing when TMDB gives %j', async (fetched, outcome) => {
    const { pipeline, mediaCredits, events } = build(target, fetched);

    await expect(pipeline.refresh('media-1')).resolves.toMatchObject({ outcome });
    expect(mediaCredits.store).not.toHaveBeenCalled();
    expect(events.emitAsync).not.toHaveBeenCalled();
  });

  it('lets a TMDB failure fail the job so it is retried', async () => {
    const { pipeline, tmdb, mediaCredits } = build(target);
    tmdb.getFullCredits.mockRejectedValue(new Error('TMDB 503'));

    await expect(pipeline.refresh('media-1')).rejects.toThrow('TMDB 503');
    expect(mediaCredits.store).not.toHaveBeenCalled();
  });
});
