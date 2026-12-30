import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import { TrailerAction, TrailerStatus } from '@/modules/fixes/domain/constants/trailer.constants';
import { FixValueProblem } from '@/modules/fixes/domain/errors/fix.errors';

import { TrailerFixesService } from './trailer-fixes.service';

const NOW = new Date('2026-12-30T12:00:00Z');
const KEY = 'dQw4w9WgXcQ';
const LINK = `https://youtu.be/${KEY}`;
const TITLE = { type: 'movie', tmdbId: 1, slug: 'dune' };
const CHANGE = { field: FixField.MEDIA_VIDEOS, overrideId: 'row', revisionId: 'revision', seq: 1 };
const LISTED = { shown: [], hidden: [], originalLanguage: 'en' };
const REQUEST = {
  mediaItemId: 'media',
  key: KEY,
  expectedHeadSeq: 0,
  clientKey: 'form',
  actorId: 'admin',
};
const ADD = { ...REQUEST, action: TrailerAction.ADD, name: ' Трейлер ', language: 'uk' };

const refusedWith = (problem: string) => ({
  code: ErrorCode.INVALID_FIX_VALUE,
  details: { field: FixField.MEDIA_VIDEOS, problem },
});

describe('TrailerFixesService', () => {
  const trailers = { list: jest.fn(), find: jest.fn(), publish: jest.fn() };
  const videos = { findVideo: jest.fn() };
  const languages = { listBlockedLanguages: jest.fn() };
  const page = { refresh: jest.fn() };
  let service: TrailerFixesService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    languages.listBlockedLanguages.mockResolvedValue(['ru']);
    videos.findVideo.mockResolvedValue({ name: 'Dune | Official Trailer' });
    trailers.find.mockResolvedValue({ status: TrailerStatus.NEW, text: null, headSeq: 0 });
    trailers.publish.mockResolvedValue({ title: TITLE, change: CHANGE, trailers: LISTED });
    service = new TrailerFixesService(trailers, videos, languages, page as never, {
      now: () => NOW,
    });
  });

  afterEach(() => jest.restoreAllMocks());

  describe('lookUp', () => {
    it('names a new video', async () => {
      await expect(service.lookUp('media', LINK)).resolves.toEqual({
        key: KEY,
        name: 'Dune | Official Trailer',
        language: null,
        status: TrailerStatus.NEW,
        headSeq: 0,
      });
      expect(trailers.find).toHaveBeenCalledWith('media', KEY);
    });

    it('does not ask YouTube about a video that the title already has', async () => {
      const text = { name: 'Дюна', language: 'uk' };
      trailers.find.mockResolvedValue({ status: TrailerStatus.HIDDEN, text, headSeq: 3 });

      await expect(service.lookUp('media', LINK)).resolves.toEqual({
        key: KEY,
        ...text,
        status: TrailerStatus.HIDDEN,
        headSeq: 3,
      });
      expect(videos.findVideo).not.toHaveBeenCalled();
    });

    it('refuses a link to something else and a video that cannot be shown', async () => {
      await expect(service.lookUp('media', 'https://vimeo.com/1')).rejects.toMatchObject(
        refusedWith(FixValueProblem.NOT_YOUTUBE_LINK),
      );
      expect(trailers.find).not.toHaveBeenCalled();
      videos.findVideo.mockResolvedValue(null);
      await expect(service.lookUp('media', LINK)).rejects.toMatchObject(
        refusedWith(FixValueProblem.VIDEO_UNAVAILABLE),
      );
    });
  });

  describe('publish', () => {
    it('adds a cleaned trailer and refreshes the page', async () => {
      await expect(service.publish(ADD)).resolves.toEqual({
        change: CHANGE,
        trailers: { ...LISTED, blockedLanguages: ['ru'] },
      });
      expect(trailers.publish).toHaveBeenCalledWith({
        ...REQUEST,
        change: { action: TrailerAction.ADD, text: { name: 'Трейлер', language: 'uk' } },
        now: NOW,
      });
      expect(page.refresh).toHaveBeenCalledWith(TITLE);
    });

    it('asks YouTube again only before it adds a video', async () => {
      await service.publish({ ...ADD, action: TrailerAction.EDIT });
      await service.publish({ ...REQUEST, action: TrailerAction.HIDE });
      await service.publish({ ...REQUEST, action: TrailerAction.SHOW });
      expect(videos.findVideo).not.toHaveBeenCalled();

      videos.findVideo.mockResolvedValue(null);
      trailers.publish.mockClear();
      await expect(service.publish(ADD)).rejects.toMatchObject(
        refusedWith(FixValueProblem.VIDEO_UNAVAILABLE),
      );
      expect(trailers.publish).not.toHaveBeenCalled();
    });

    it.each([
      [{ name: ' ' }, FixValueProblem.EMPTY],
      [{ language: undefined }, FixValueProblem.LANGUAGE_REQUIRED],
      [{ language: 'ru' }, FixValueProblem.LANGUAGE_BLOCKED],
    ])('refuses %p before it asks anybody', async (over, problem) => {
      await expect(service.publish({ ...ADD, ...over })).rejects.toMatchObject(
        refusedWith(problem),
      );
      expect(videos.findVideo).not.toHaveBeenCalled();
      expect(trailers.publish).not.toHaveBeenCalled();
    });

    it('leaves the page alone when nothing has changed', async () => {
      trailers.publish.mockResolvedValue({ title: TITLE, change: null, trailers: LISTED });
      await service.publish({ ...REQUEST, action: TrailerAction.HIDE });
      expect(page.refresh).not.toHaveBeenCalled();
    });
  });
});
