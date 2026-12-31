import { MediaType } from '@/common/enums/media-type.enum';
import { FeatureDisabledException } from '@/common/exceptions';

import { TitleRefreshPipeline } from './title-refresh.pipeline';

const SHOW = { type: MediaType.SHOW, tmdbId: 7 };

function build({ keepsOurTexts = true } = {}) {
  const sync = {
    getSlugByTmdbId: jest.fn().mockResolvedValue('tmdb-7'),
    refreshMedia: jest.fn().mockResolvedValue('updated'),
  };
  const pages = { invalidateAfterSync: jest.fn().mockResolvedValue(undefined) };
  const pipeline = new TitleRefreshPipeline(sync as never, pages as never, { keepsOurTexts });
  return { sync, pages, pipeline };
}

describe('TitleRefreshPipeline', () => {
  it('refreshes the title and then its page, also at the address it had before', async () => {
    const { sync, pages, pipeline } = build();

    await expect(pipeline.refresh(SHOW, 'job-1')).resolves.toEqual({ outcome: 'updated' });

    expect(sync.refreshMedia).toHaveBeenCalledWith(7, MediaType.SHOW, 'job-1');
    expect(pages.invalidateAfterSync).toHaveBeenCalledWith(7, MediaType.SHOW, 'tmdb-7');
  });

  it('leaves the page alone when the source no longer has the title', async () => {
    const { sync, pages, pipeline } = build();
    sync.refreshMedia.mockResolvedValue('not_on_source');

    await expect(pipeline.refresh(SHOW)).resolves.toEqual({ outcome: 'not_on_source' });
    expect(pages.invalidateAfterSync).not.toHaveBeenCalled();
  });

  it('touches nothing while the changes of moderators are not protected', async () => {
    const { sync, pipeline } = build({ keepsOurTexts: false });

    await expect(pipeline.refresh(SHOW)).rejects.toBeInstanceOf(FeatureDisabledException);
    expect(sync.refreshMedia).not.toHaveBeenCalled();
  });
});
