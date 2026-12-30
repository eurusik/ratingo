import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';

import { FixField } from '@/modules/fixes/domain/constants/fix.constants';

import { ChangedPageService, PAGE_REFRESH_WAIT_MS } from './changed-page.service';
import { DirectFixesService } from './direct-fixes.service';
import { TitleImagesService } from './title-images.service';

const NOW = new Date('2026-12-28T12:00:00Z');
const TITLE = { type: MediaType.SHOW, tmdbId: 1, slug: 'the-bear' };
const SAVED = { field: FixField.EPISODE_TITLE, overrideId: 'row', revisionId: 'revision', seq: 1 };
const COMMAND = {
  place: { mediaItemId: 'media', address: { seasonNumber: 1, episodeNumber: 4 } },
  anchor: null,
  clientKey: 'form',
  actorId: 'admin',
};

describe('DirectFixesService', () => {
  const fixes = { describePlace: jest.fn(), publishDirectly: jest.fn(), revert: jest.fn() };
  const pages = { invalidateMediaPage: jest.fn() };
  const images = { findTitle: jest.fn(), findImage: jest.fn(), listUploads: jest.fn() };
  const languages = { listBlockedLanguages: jest.fn() };
  let warn: jest.SpyInstance;
  let service: DirectFixesService;

  beforeEach(() => {
    jest.resetAllMocks();
    fixes.publishDirectly.mockResolvedValue({
      title: TITLE,
      changes: [SAVED],
      languageChanges: [],
    });
    pages.invalidateMediaPage.mockResolvedValue(undefined);
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    service = new DirectFixesService(
      fixes,
      new TitleImagesService(images, { listImages: jest.fn() }, languages),
      new ChangedPageService(pages),
      { now: () => NOW },
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const publish = (value: string | null, field: string = FixField.EPISODE_TITLE) =>
    service.publish({ ...COMMAND, changes: [{ field: field as never, seen: 'Honeydew', value }] });

  it('saves a cleaned text and refreshes the page', async () => {
    await expect(publish('  Диня\n')).resolves.toEqual([SAVED]);

    expect(fixes.publishDirectly).toHaveBeenCalledWith({
      ...COMMAND,
      changes: [{ field: FixField.EPISODE_TITLE, seen: 'Honeydew', value: 'Диня' }],
      images: [],
      now: NOW,
    });
    expect(pages.invalidateMediaPage).toHaveBeenCalledWith(MediaType.SHOW, 'the-bear');
  });

  it('saves a picture together with what is known about it', async () => {
    const image = { path: '/uk.jpg', language: 'uk', width: 2000, height: 3000 };
    const change = { field: FixField.MEDIA_POSTER, seen: '/en.jpg', value: '/uk.jpg' };
    images.findImage.mockResolvedValue(image);
    languages.listBlockedLanguages.mockResolvedValue([]);

    await service.publish({
      ...COMMAND,
      place: { mediaItemId: 'media', address: null },
      changes: [change],
    });

    expect(fixes.publishDirectly).toHaveBeenCalledWith(
      expect.objectContaining({
        changes: [change],
        images: [{ kind: 'poster', origin: 'tmdb', ...image }],
      }),
    );
  });

  it('leaves the page alone when nothing has changed', async () => {
    fixes.publishDirectly.mockResolvedValue({ title: TITLE, changes: [], languageChanges: [] });

    await expect(publish('Honeydew')).resolves.toEqual([]);
    expect(pages.invalidateMediaPage).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing to see', '\u200b', FixField.EPISODE_TITLE, 'empty'],
    ['a field of another place', 'Ведмідь', FixField.MEDIA_TITLE, 'wrong_place'],
    ['a poster of an episode', '/uk.jpg', FixField.MEDIA_POSTER, 'wrong_place'],
  ])('does not save %s', async (_, value, field, problem) => {
    await expect(publish(value, field)).rejects.toMatchObject({
      code: ErrorCode.INVALID_FIX_VALUE,
      details: { field, problem },
    });
    expect(fixes.publishDirectly).not.toHaveBeenCalled();
  });

  it('counts a fix as saved when the page could not be refreshed', async () => {
    pages.invalidateMediaPage.mockRejectedValue(new Error('storefront is down'));

    await expect(publish('Диня')).resolves.toEqual([SAVED]);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'the-bear', reason: 'storefront is down' }),
    );
  });

  it('does not keep a person waiting for a slow refresh', async () => {
    jest.useFakeTimers();
    pages.invalidateMediaPage.mockReturnValue(new Promise(() => undefined));

    const published = publish('Диня');
    await jest.advanceTimersByTimeAsync(PAGE_REFRESH_WAIT_MS);

    await expect(published).resolves.toEqual([SAVED]);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
