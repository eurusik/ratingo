import { MediaType } from '@/common/enums/media-type.enum';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';

import type { ChangedPageService } from './changed-page.service';
import { StillFixesService } from './still-fixes.service';

const NOW = new Date('2027-01-01T12:00:00Z');
const TITLE = { type: MediaType.MOVIE, tmdbId: 7 };
const STILL = { path: '/a.jpg', width: 1920, height: 1080 };
const REQUEST = {
  mediaItemId: 'media',
  path: STILL.path,
  isHidden: true,
  expectedHeadSeq: 0,
  clientKey: 'key',
  actorId: 'person',
};
const CHANGE = { field: FixField.MEDIA_STILLS, overrideId: 'row', revisionId: 'revision', seq: 1 };

describe('StillFixesService', () => {
  const stills = { findEdits: jest.fn(), publish: jest.fn() };
  const source = { listStills: jest.fn() };
  const refresh = jest.fn();
  const service = new StillFixesService(
    stills,
    source,
    { refresh } as unknown as ChangedPageService,
    { now: () => NOW },
  );

  beforeEach(() => {
    jest.resetAllMocks();
    stills.findEdits.mockResolvedValue({ title: TITLE, edits: [], backdropPaths: [] });
    stills.publish.mockResolvedValue({ title: { ...TITLE, slug: 'dune' }, change: CHANGE });
    source.listStills.mockResolvedValue([STILL]);
  });

  it('lists stills of the title with what was changed', async () => {
    await expect(service.list('media')).resolves.toEqual({
      shown: [{ ...STILL, headSeq: 0, changedBy: null }],
      hidden: [],
    });
    expect(source.listStills).toHaveBeenCalledWith(TITLE);
  });

  it('hides a known still and refreshes the page', async () => {
    await expect(service.publish(REQUEST)).resolves.toEqual(CHANGE);
    expect(stills.publish).toHaveBeenCalledWith({ ...REQUEST, now: NOW });
    expect(refresh).toHaveBeenCalledWith({ ...TITLE, slug: 'dune' });
  });

  it('refuses to hide a picture that is not a still of the title', async () => {
    source.listStills.mockResolvedValue([]);
    await expect(service.publish(REQUEST)).rejects.toMatchObject({
      details: { field: 'media.stills', problem: 'still_unknown' },
    });
    expect(stills.publish).not.toHaveBeenCalled();
  });

  it('shows a still again even when TMDB no longer has it', async () => {
    source.listStills.mockResolvedValue([]);
    await service.publish({ ...REQUEST, isHidden: false });
    expect(stills.publish).toHaveBeenCalled();
  });

  it('leaves the page alone when nothing has changed', async () => {
    stills.publish.mockResolvedValue({ title: { ...TITLE, slug: 'dune' }, change: null });
    await expect(service.publish(REQUEST)).resolves.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });
});
