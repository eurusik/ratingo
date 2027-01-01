import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import { ImageKind } from '@/modules/fixes/domain/constants/image.constants';
import type { RatedImage } from '@/modules/fixes/domain/entities/title-image.entity';

import { TitleImagesService } from './title-images.service';

const MEDIA_ID = 'media';
const TITLE = {
  type: MediaType.SHOW,
  tmdbId: 1,
  originalLanguage: 'en',
  shown: { poster: '/shown.jpg', backdrop: null },
};
const OWN = `/own/p${'0a'.repeat(16)}.jpg`;
const DOWN = new TmdbApiException('timeout');

function image(path: string, language: string): RatedImage {
  return { path, language, width: 2000, height: 3000, rating: 5 };
}

describe('TitleImagesService', () => {
  const images = { findTitle: jest.fn(), findImage: jest.fn(), listUploads: jest.fn() };
  const source = { listImages: jest.fn() };
  const languages = { listBlockedLanguages: jest.fn() };
  const service = new TitleImagesService(images, source, languages);
  let warn: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    images.findTitle.mockResolvedValue(TITLE);
    images.findImage.mockResolvedValue(null);
    images.listUploads.mockResolvedValue([]);
    languages.listBlockedLanguages.mockResolvedValue(['ru']);
    source.listImages.mockResolvedValue({
      poster: [image('/en.jpg', 'en'), image('/ru.jpg', 'ru'), image('/uk.jpg', 'uk')],
      backdrop: [image('/wide.jpg', 'zxx')],
    });
  });

  afterAll(() => jest.restoreAllMocks());

  const choose = (path: string | null, field: string = FixField.MEDIA_POSTER, language?: string) =>
    service.choose(MEDIA_ID, [
      { field: field as never, seen: '/shown.jpg', value: path, language },
    ]);

  describe('the list', () => {
    it('starts with the site language and leaves out blocked ones', async () => {
      const list = await service.list(MEDIA_ID, ImageKind.POSTER);

      expect(list).toMatchObject({ current: '/shown.jpg', hasSourceFailed: false });
      expect(list.images.map(({ path }) => path)).toEqual(['/uk.jpg', '/en.jpg']);
    });

    it('still opens when the source is down', async () => {
      source.listImages.mockRejectedValue(DOWN);

      await expect(service.list(MEDIA_ID, ImageKind.BACKDROP)).resolves.toEqual({
        current: null,
        own: [],
        images: [],
        hasSourceFailed: true,
        originalLanguage: TITLE.originalLanguage,
        blockedLanguages: ['ru'],
      });
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ mediaItemId: MEDIA_ID, reason: DOWN.message }),
      );
    });

    it('has the uploaded ones too, also when nobody has named their language yet', async () => {
      images.listUploads.mockResolvedValue([
        { ...image(OWN, 'uk'), language: null },
        image('/own/ru.jpg', 'ru'),
      ]);

      const { own } = await service.list(MEDIA_ID, ImageKind.POSTER);

      expect(images.listUploads).toHaveBeenCalledWith(MEDIA_ID, 'poster');
      expect(own.map(({ path }) => path)).toEqual([OWN]);
    });

    it('answers 404 for an unknown title without asking the source', async () => {
      images.findTitle.mockResolvedValue(null);

      await expect(service.list(MEDIA_ID, ImageKind.POSTER)).rejects.toMatchObject({
        code: ErrorCode.MEDIA_NOT_FOUND,
      });
      expect(source.listImages).not.toHaveBeenCalled();
    });
  });

  describe('the choice', () => {
    it('takes a picture of the title with its language and size', async () => {
      await expect(choose('/uk.jpg')).resolves.toEqual([
        {
          kind: 'poster',
          origin: 'tmdb',
          path: '/uk.jpg',
          language: 'uk',
          width: 2000,
          height: 3000,
        },
      ]);
    });

    it('takes a picture chosen before without asking the source', async () => {
      source.listImages.mockRejectedValue(DOWN);
      images.findImage.mockResolvedValue(image('/old.jpg', 'uk'));

      await expect(choose('/old.jpg')).resolves.toMatchObject([{ path: '/old.jpg' }]);
      expect(source.listImages).not.toHaveBeenCalled();
    });

    it('lets phones keep the backdrop that stands now, even when the source has lost it', async () => {
      images.findTitle.mockResolvedValue({
        ...TITLE,
        shown: { poster: '/shown.jpg', backdrop: '/now.jpg' },
      });
      source.listImages.mockRejectedValue(DOWN);

      await expect(choose('/now.jpg', FixField.MEDIA_MOBILE_BACKDROP)).resolves.toEqual([]);
      await expect(choose('/now.jpg', FixField.MEDIA_POSTER)).rejects.toMatchObject({
        code: ErrorCode.TMDB_API_ERROR,
      });
    });

    it.each([
      ['a picture of nobody', '/x.jpg', FixField.MEDIA_POSTER, 'image_unknown'],
      ['a backdrop as a poster', '/wide.jpg', FixField.MEDIA_POSTER, 'image_unknown'],
      ['a poster as a backdrop', '/uk.jpg', FixField.MEDIA_BACKDROP, 'image_unknown'],
      ['a blocked language', '/ru.jpg', FixField.MEDIA_POSTER, 'language_blocked'],
    ])('refuses %s', async (_, path, field, problem) => {
      await expect(choose(path, field)).rejects.toMatchObject({
        code: ErrorCode.INVALID_FIX_VALUE,
        details: { field, problem },
      });
    });

    it('refuses a picture chosen before its language was blocked', async () => {
      images.findImage.mockResolvedValue(image('/old.jpg', 'ru'));

      await expect(choose('/old.jpg')).rejects.toMatchObject({
        details: { problem: 'language_blocked' },
      });
    });

    it('fails when the source is down, so nothing unchecked is saved', async () => {
      source.listImages.mockRejectedValue(DOWN);

      await expect(choose('/uk.jpg')).rejects.toMatchObject({ code: ErrorCode.TMDB_API_ERROR });
    });

    it('takes an uploaded picture with the language the person named', async () => {
      images.findImage.mockResolvedValue({ ...image(OWN, 'uk'), language: null });

      await expect(choose(OWN, FixField.MEDIA_POSTER, 'de')).resolves.toEqual([
        { kind: 'poster', origin: 'upload', path: OWN, language: 'de', width: 2000, height: 3000 },
      ]);
      expect(source.listImages).not.toHaveBeenCalled();
    });

    it.each([
      ['without a language', undefined, 'language_required'],
      ['with a strange language', 'Deutsch', 'language_required'],
      ['with a blocked language', 'ru', 'language_blocked'],
    ])('refuses an uploaded picture %s', async (_, language, problem) => {
      images.findImage.mockResolvedValue(image(OWN, 'uk'));

      await expect(choose(OWN, FixField.MEDIA_POSTER, language)).rejects.toMatchObject({
        code: ErrorCode.INVALID_FIX_VALUE,
        details: { problem },
      });
    });

    it('refuses an uploaded picture that is gone or belongs elsewhere', async () => {
      await expect(choose(OWN, FixField.MEDIA_POSTER, 'uk')).rejects.toMatchObject({
        details: { problem: 'image_not_ready' },
      });
      expect(source.listImages).not.toHaveBeenCalled();
    });

    it('takes the language of a TMDB picture from TMDB, whatever was sent', async () => {
      await expect(choose('/uk.jpg', FixField.MEDIA_POSTER, 'de')).resolves.toMatchObject([
        { language: 'uk' },
      ]);
    });

    it('has nothing to check for a text or a return to the source', async () => {
      await expect(choose(null)).resolves.toEqual([]);
      await expect(choose('Ведмідь', FixField.MEDIA_TITLE)).resolves.toEqual([]);
      expect(images.findTitle).not.toHaveBeenCalled();
    });
  });

  describe('the replaced picture', () => {
    const REPLACED = {
      kind: 'poster',
      origin: 'tmdb',
      path: '/shown.jpg',
      language: 'en',
      width: 2000,
      height: 3000,
    };

    beforeEach(() => {
      images.findImage.mockImplementation(({ path }) =>
        Promise.resolve(path === OWN ? image(OWN, 'uk') : null),
      );
      source.listImages.mockResolvedValue({
        poster: [image('/shown.jpg', 'en'), image('/uk.jpg', 'uk')],
        backdrop: [],
      });
    });

    it('is remembered with its language, by the same request to the source', async () => {
      await expect(choose('/uk.jpg')).resolves.toEqual([
        expect.objectContaining({ path: '/uk.jpg', language: 'uk' }),
        REPLACED,
      ]);
      expect(source.listImages).toHaveBeenCalledTimes(1);
    });

    it('is remembered when an uploaded one takes its place', async () => {
      await expect(choose(OWN, FixField.MEDIA_POSTER, 'uk')).resolves.toEqual([
        expect.objectContaining({ path: OWN }),
        REPLACED,
      ]);
    });

    it('does not hold the edit back when the source fails', async () => {
      source.listImages.mockRejectedValue(DOWN);

      await expect(choose(OWN, FixField.MEDIA_POSTER, 'uk')).resolves.toHaveLength(1);
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'fixes.replaced_images_failed',
          mediaItemId: MEDIA_ID,
          reason: DOWN.message,
        }),
      );
    });

    it('does not hold the edit back when the source is slow', async () => {
      jest.useFakeTimers();
      source.listImages.mockReturnValue(new Promise(() => undefined));

      const chosen = choose(OWN, FixField.MEDIA_POSTER, 'uk');
      await jest.advanceTimersByTimeAsync(2_000);

      await expect(chosen).resolves.toHaveLength(1);
      jest.useRealTimers();
    });

    it('is left out when the source no longer has it', async () => {
      source.listImages.mockResolvedValue({ poster: [], backdrop: [] });

      await expect(choose(OWN, FixField.MEDIA_POSTER, 'uk')).resolves.toHaveLength(1);
      expect(warn).not.toHaveBeenCalled();
    });

    it.each([
      ['is an uploaded one', OWN],
      ['is not there', null],
    ])('needs no request when it %s', async (_, seen) => {
      await service.choose(MEDIA_ID, [
        { field: FixField.MEDIA_POSTER, seen, value: OWN, language: 'de' },
      ]);

      expect(source.listImages).not.toHaveBeenCalled();
    });
  });
});
