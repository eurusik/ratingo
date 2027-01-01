import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { eq } from 'drizzle-orm';

import { ErrorCode } from '@/common/enums/error-code.enum';
import * as schema from '@/database/schema';
import { ImageUploadsService } from '@/modules/fixes/application/services/image-uploads.service';
import { UnusedImagesService } from '@/modules/fixes/application/services/unused-images.service';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import { ImageKind } from '@/modules/fixes/domain/constants/image.constants';
import type { OwnImageFile } from '@/modules/fixes/domain/entities/own-image-file.entity';
import { DrizzleImageUploadRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-image-upload.repository';
import { DrizzleImageRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-image.repository';

import { FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const { MEDIA_POSTER } = FixField;
const { POSTER, BACKDROP } = ImageKind;
const SEASONS = { 1: [sent(1, 'Pilot')] };
const FROM_TMDB = { posterPath: '/en.jpg', backdropPath: '/wide.jpg' };
const NOW = new Date('2026-12-28T12:00:00Z');
const hoursLater = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);
const file = (text: string) => Buffer.from(`\x89PNG\r\n\x1a\n${text}`, 'latin1');

describeWithDatabase('uploaded pictures on a migrated database', () => {
  let fixes: FixesDatabase;
  let uploads: DrizzleImageUploadRepository;
  let service: ImageUploadsService;
  let cleanup: UnusedImagesService;
  let now: Date;
  const files = new Map<string, Buffer>();
  const store = {
    isEnabled: true,
    read: jest.fn(),
    put: jest.fn(({ size, name }: OwnImageFile, content: Buffer) =>
      Promise.resolve(void files.set(`${size}/${name}`, content)),
    ),
    remove: jest.fn(({ size, name }: OwnImageFile) =>
      Promise.resolve(void files.delete(`${size}/${name}`)),
    ),
  };

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
    uploads = new DrizzleImageUploadRepository(fixes.db);
    const clock = { now: () => now };
    const processor = {
      isAvailable: () => true,
      measure: () =>
        Promise.resolve({ width: 1000, height: 1500, format: 'png' as const, isAnimated: false }),
      render: (content: Buffer, { renditions }: { renditions: readonly { size: string }[] }) =>
        Promise.resolve(renditions.map(({ size }) => ({ size, content }))),
    };
    const images = new DrizzleImageRepository(fixes.db);
    service = new ImageUploadsService(images, uploads, store, processor, clock);
    cleanup = new UnusedImagesService(uploads, store, clock);
  });

  beforeEach(async () => {
    now = NOW;
    files.clear();
    fixes.sourceImages = {
      poster: [{ path: '/uk.jpg', language: 'uk', width: 2000, height: 3000, rating: 5 }],
      backdrop: [],
    };
    await fixes.startShow(SEASONS, FROM_TMDB);
  });

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  const upload = async (text = 'one') => {
    const { mediaItemId, userId } = fixes;
    const command = { mediaItemId, kind: POSTER, file: file(text), actorId: userId };
    return (await service.upload(command)).path;
  };

  const publish = (seen: string | null, value: string | null, language?: string) =>
    fixes.directFixes.publish({
      place: { mediaItemId: fixes.mediaItemId, address: null },
      anchor: null,
      changes: [{ field: MEDIA_POSTER, seen, value, language }],
      clientKey: randomUUID(),
      actorId: fixes.userId,
    });

  const listOwn = async (kind: 'poster' | 'backdrop' = POSTER) =>
    (await fixes.titleImages.list(fixes.mediaItemId, kind)).own;

  it('waits in the list until someone publishes it with a language', async () => {
    const path = await upload();

    expect(files.size).toBe(7);
    await expect(listOwn()).resolves.toEqual([{ path, language: null, width: 1000, height: 1500 }]);
    await expect(listOwn(BACKDROP)).resolves.toEqual([]);
    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/en.jpg' });

    await publish('/en.jpg', path, 'de');

    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: path });
    await expect(fixes.chosenImages()).resolves.toMatchObject([
      { origin: 'upload', path, language: 'de', publishedAt: expect.any(Date) },
    ]);
  });

  it('stays through a sync, a night check, a return and a revert', async () => {
    const path = await upload();
    await publish('/en.jpg', path, 'uk');
    await fixes.sync(SEASONS, { ...FROM_TMDB, posterPath: '/new.jpg' });
    await fixes.showPosterAround('/around.jpg');
    await fixes.driftCheck.healAll();
    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: path });

    const [returned] = await publish(path, null);
    await expect(fixes.shownPictures()).resolves.not.toMatchObject({ poster: path });
    await fixes.revisionLog.revert({
      revisionId: returned.revisionId,
      expectedHeadSeq: returned.seq,
      reason: { code: null, note: null },
      actorId: fixes.userId,
    });
    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: path });
  });

  it('is one picture for the same file, also when it is sent twice at once', async () => {
    const paths = await Promise.all([upload(), upload()]);
    now = hoursLater(5);
    paths.push(await upload());

    expect(new Set(paths).size).toBe(1);
    await expect(fixes.chosenImages()).resolves.toMatchObject([{ touchedAt: hoursLater(5) }]);
    await expect(upload('two')).resolves.not.toBe(paths[0]);
  });

  it('is finished by the next try when the files were not stored', async () => {
    store.put.mockRejectedValueOnce(new Error('disk is full'));
    await expect(upload()).rejects.toThrow('disk is full');
    await expect(listOwn()).resolves.toEqual([]);

    const path = await upload();

    await expect(listOwn()).resolves.toMatchObject([{ path }]);
    await expect(fixes.chosenImages()).resolves.toHaveLength(1);
  });

  it('gets another language without a line in the journal', async () => {
    const path = await upload();
    await publish('/en.jpg', path, 'uk');

    await expect(publish(path, path, 'en')).resolves.toEqual([]);

    await expect(fixes.chosenImages()).resolves.toMatchObject([{ path, language: 'en' }]);
    const [override] = await fixes.overrides();
    await expect(fixes.revisions(override.id)).resolves.toHaveLength(1);
  });

  it('keeps the language when the poster has changed meanwhile', async () => {
    const path = await upload();
    await publish('/en.jpg', path, 'uk');

    await expect(publish('/en.jpg', path, 'en')).rejects.toMatchObject({
      code: ErrorCode.VALUE_CHANGED,
    });
    await expect(fixes.chosenImages()).resolves.toMatchObject([{ language: 'uk' }]);
  });

  it('does not belong to another title', async () => {
    const path = await upload();
    await fixes.startShow(SEASONS, FROM_TMDB);

    await expect(publish('/en.jpg', path, 'uk')).rejects.toMatchObject({
      details: { problem: 'image_not_ready' },
    });
    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/en.jpg' });
  });

  describe('the cleanup', () => {
    it('removes only what nobody published for a day', async () => {
      const published = await upload('published');
      await publish('/en.jpg', published, 'uk');
      await publish(published, '/uk.jpg');
      await upload('forgotten');
      now = hoursLater(1);
      const fresh = await upload('fresh');
      now = hoursLater(24.5);

      await cleanup.clean();

      const left = (await fixes.chosenImages()).map(({ path }) => path);
      expect(left.sort()).toEqual([published, fresh, '/uk.jpg'].sort());
      expect(files.size).toBe(14);
    });

    it('counts the day from the last upload of the same file', async () => {
      const path = await upload();
      now = hoursLater(23);
      await upload();
      now = hoursLater(25);

      await cleanup.clean();

      await expect(listOwn()).resolves.toMatchObject([{ path }]);
    });

    it('does not take what was published or uploaded again after it was found', async () => {
      const again = await upload('again');
      const published = await upload('published');
      const options = { touchedBefore: hoursLater(1), now: hoursLater(25) };
      const found = (await uploads.findUnused({ ...options, limit: 200 })).filter(
        ({ mediaItemId }) => mediaItemId === fixes.mediaItemId,
      );
      expect(found).toHaveLength(2);
      now = hoursLater(25);
      await upload('again');
      await publish('/en.jpg', published, 'uk');

      for (const image of found) {
        await expect(uploads.claimUnused(image, options)).resolves.toBe(false);
      }
      const own = (await listOwn()).map(({ path }) => path);
      expect(own.sort()).toEqual([again, published].sort());
    });

    it.each([1, 2, 3])(
      'removes a picture or lets it be published, never both, run %i',
      async () => {
        const path = await upload();
        now = hoursLater(25);

        const [published] = await Promise.allSettled([
          publish('/en.jpg', path, 'uk'),
          cleanup.clean(),
        ]);

        const { poster } = await fixes.shownPictures();
        const rows = await fixes.chosenImages();
        if (published.status === 'fulfilled') {
          expect(poster).toBe(path);
          expect(rows).toMatchObject([{ path, readyAt: expect.any(Date), removingAt: null }]);
          expect(files.size).toBe(7);
        } else {
          expect(published.reason).toMatchObject({ details: { problem: 'image_not_ready' } });
          expect(poster).toBe('/en.jpg');
          expect(rows).toEqual([]);
          expect(files.size).toBe(0);
        }
      },
    );

    it('goes on the next night with what it did not finish', async () => {
      const path = await upload();
      now = hoursLater(25);
      store.remove.mockRejectedValueOnce(new Error('no access'));
      await cleanup.clean();
      await expect(fixes.chosenImages()).resolves.toMatchObject([{ path, readyAt: null }]);
      await expect(publish('/en.jpg', path, 'uk')).rejects.toMatchObject({
        details: { problem: 'image_not_ready' },
      });

      const again = await upload();
      expect(again).not.toBe(path);
      await cleanup.clean();

      await expect(fixes.chosenImages()).resolves.toMatchObject([{ path: again }]);
      expect(files.size).toBe(7);
    });

    it('never touches a picture that the title or its journal still mentions', async () => {
      const path = await upload();
      await publish('/en.jpg', path, 'uk');
      await publish(path, null);
      await fixes.db
        .update(schema.catalogImages)
        .set({ publishedAt: null })
        .where(eq(schema.catalogImages.path, path));
      now = hoursLater(48);

      await cleanup.clean();

      await expect(listOwn()).resolves.toMatchObject([{ path }]);
      expect(files.size).toBe(7);
    });

    it('never touches a picture that only phones show', async () => {
      const path = await upload();
      await fixes.db
        .update(schema.mediaItems)
        .set({ mobileBackdropPath: path })
        .where(eq(schema.mediaItems.id, fixes.mediaItemId));
      now = hoursLater(48);

      await cleanup.clean();

      await expect(listOwn()).resolves.toMatchObject([{ path }]);
    });
  });
});
