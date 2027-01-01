import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import { OverrideState } from '@/modules/fixes/domain/constants/override.constants';
import type { RatedImage } from '@/modules/fixes/domain/entities/title-image.entity';

import { FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const { MEDIA_POSTER, MEDIA_BACKDROP, MEDIA_MOBILE_BACKDROP, MEDIA_TITLE } = FixField;
const SEASONS = { 1: [sent(1, 'Pilot')] };
const FROM_TMDB = { posterPath: '/en.jpg', backdropPath: '/wide.jpg' };

function image(path: string, language: string): RatedImage {
  return { path, language, width: 2000, height: 3000, rating: 5 };
}

describeWithDatabase('pictures on a migrated database', () => {
  let fixes: FixesDatabase;

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
  });

  beforeEach(async () => {
    fixes.sourceImages = {
      poster: [image('/en.jpg', 'en'), image('/uk.jpg', 'uk'), image('/uk2.jpg', 'uk')],
      backdrop: [image('/wide.jpg', 'zxx'), image('/wide2.jpg', 'zxx')],
    };
    await fixes.startShow(SEASONS, FROM_TMDB);
  });

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  const place = () => ({ mediaItemId: fixes.mediaItemId, address: null });

  const send = (
    field: typeof MEDIA_POSTER | typeof MEDIA_BACKDROP,
    { seen, value, clientKey = randomUUID() }: { seen: string; value: string; clientKey?: string },
  ) =>
    fixes.directFixes.publish({
      place: place(),
      anchor: null,
      changes: [{ field, seen, value }],
      clientKey,
      actorId: fixes.userId,
    });

  const publishPoster = async (value: string | null) => {
    const saved = await fixes.publish(MEDIA_POSTER, value);
    if (!saved) throw new Error('Nothing was published');
    return saved;
  };

  const journal = async () => {
    const { revisions } = await fixes.revisionLog.list({
      mediaItemId: fixes.mediaItemId,
      onlyReverted: false,
      search: null,
      afterId: null,
      limit: 50,
    });
    return revisions;
  };

  it('shows our poster and remembers what was chosen and what it replaced', async () => {
    await publishPoster('/uk.jpg');

    await expect(fixes.shownPictures()).resolves.toEqual({
      poster: '/uk.jpg',
      backdrop: '/wide.jpg',
    });
    await expect(fixes.overrides()).resolves.toMatchObject([
      { field: MEDIA_POSTER, value: '/uk.jpg', sourceValue: '/en.jpg', state: 'active' },
    ]);
    await expect(fixes.chosenImages()).resolves.toMatchObject([
      { kind: 'poster', origin: 'tmdb', path: '/en.jpg', language: 'en' },
      {
        kind: 'poster',
        origin: 'tmdb',
        path: '/uk.jpg',
        language: 'uk',
        addedBy: fixes.userId,
        publishedAt: expect.any(Date),
      },
    ]);
    expect(fixes.refreshedPages).toEqual([`source-show-${fixes.tmdbId}`]);

    const { pictures, texts } = await fixes.directFixes.describe(place());
    expect(texts.map(({ field }) => field)).not.toContain(MEDIA_POSTER);
    expect(pictures).toEqual([
      {
        field: MEDIA_POSTER,
        text: '/uk.jpg',
        sourceText: '/en.jpg',
        isOurs: true,
        changedBy: { username: `fixes_${fixes.userId}`, changedAt: expect.any(Date) },
      },
      {
        field: MEDIA_BACKDROP,
        text: '/wide.jpg',
        sourceText: '/wide.jpg',
        isOurs: false,
        changedBy: null,
      },
      {
        field: MEDIA_MOBILE_BACKDROP,
        text: null,
        sourceText: null,
        isOurs: false,
        changedBy: null,
      },
    ]);
  });

  it('keeps both of ours through syncs, also when the source loses its pictures', async () => {
    await publishPoster('/uk.jpg');
    await fixes.publish(MEDIA_BACKDROP, '/wide2.jpg');

    await fixes.sync(SEASONS, { posterPath: '/new.jpg', backdropPath: '/new-wide.jpg' });
    await fixes.sync(SEASONS, { posterPath: '/newer.jpg', backdropPath: null });
    await fixes.stub('Renamed', `source-show-${fixes.tmdbId}`);

    await expect(fixes.shownPictures()).resolves.toEqual({
      poster: '/uk.jpg',
      backdrop: '/wide2.jpg',
    });
    const overrides = await fixes.overrides();
    expect(overrides.map(({ field, state }) => [field, state])).toEqual([
      [MEDIA_POSTER, OverrideState.ACTIVE],
      [MEDIA_BACKDROP, OverrideState.ACTIVE],
    ]);
    expect(overrides[0].sourceValue).toBe('/newer.jpg');
    expect(overrides.map(({ sourceChangedAt }) => sourceChangedAt)).toEqual([null, null]);
    expect(fixes.drift).toEqual([]);
  });

  it.each([0, 1, 2, 3])('stays ours when a sync runs at the same time, run %i', async () => {
    await Promise.all([
      fixes.sync(SEASONS, { ...FROM_TMDB, title: 'Renamed' }),
      send(MEDIA_POSTER, { seen: '/en.jpg', value: '/uk.jpg' }),
      fixes.sync(SEASONS, FROM_TMDB),
    ]);
    await fixes.sync(SEASONS, FROM_TMDB);

    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/uk.jpg' });
  });

  it('comes back at night when something wrote past the guard', async () => {
    await publishPoster('/uk.jpg');
    await fixes.showPosterAround('/around.jpg');

    await fixes.driftCheck.healAll();

    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/uk.jpg' });
  });

  it('gives the poster back to the source, as it is now', async () => {
    await publishPoster('/uk.jpg');
    await fixes.sync(SEASONS, { ...FROM_TMDB, posterPath: '/new.jpg' });

    await publishPoster(null);

    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/new.jpg' });
  });

  it('can be reverted step by step and shows what comes back', async () => {
    const first = await publishPoster('/uk.jpg');
    const second = await publishPoster('/uk2.jpg');
    const describe = (id: string) => fixes.revisionLog.describe(id, fixes.userId);

    await expect(describe(second.revisionId)).resolves.toMatchObject({
      restoredPicture: { path: '/uk.jpg', language: 'uk' },
    });
    await expect(describe(first.revisionId)).resolves.toMatchObject({
      restoredPicture: { path: '/en.jpg', language: 'en' },
      laterChanges: [{ pictureAfter: { path: '/uk2.jpg', language: 'uk' }, textAfter: null }],
    });

    await fixes.revisionLog.revert({
      revisionId: second.revisionId,
      expectedHeadSeq: 2,
      reason: { code: null, note: null },
      actorId: fixes.userId,
    });
    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/uk.jpg' });
  });

  it('writes pictures and texts into one journal', async () => {
    await publishPoster('/uk.jpg');
    await fixes.publish(MEDIA_TITLE, 'Ведмідь');

    await expect(journal()).resolves.toMatchObject([
      { field: MEDIA_TITLE, textAfter: 'Ведмідь', pictureBefore: null, pictureAfter: null },
      {
        field: MEDIA_POSTER,
        textBefore: null,
        textAfter: null,
        pictureBefore: { path: '/en.jpg', language: 'en' },
        pictureAfter: { path: '/uk.jpg', language: 'uk' },
        isBeforeOurs: false,
        isAfterOurs: true,
      },
    ]);
  });

  it('answers a repeated request once, also when the source is down by then', async () => {
    const clientKey = randomUUID();
    const form = { seen: '/en.jpg', value: '/uk.jpg', clientKey };
    const first = await send(MEDIA_POSTER, form);
    fixes.sourceImages = { poster: [], backdrop: [] };

    await expect(send(MEDIA_POSTER, form)).resolves.toEqual(first);
    await expect(fixes.chosenImages()).resolves.toHaveLength(2);
    await expect(fixes.fixesOfPerson()).resolves.toHaveLength(1);
  });

  it('saves nothing when the poster has changed meanwhile', async () => {
    await publishPoster('/uk.jpg');

    await expect(send(MEDIA_POSTER, { seen: '/en.jpg', value: '/uk2.jpg' })).rejects.toMatchObject({
      code: ErrorCode.VALUE_CHANGED,
    });
    await expect(fixes.chosenImages()).resolves.toHaveLength(2);
  });

  it('changes nothing when the shown poster is chosen', async () => {
    await expect(send(MEDIA_POSTER, { seen: '/en.jpg', value: '/en.jpg' })).resolves.toEqual([]);
    await expect(fixes.chosenImages()).resolves.toEqual([]);
  });

  it('saves a picture that two people choose one after another only once', async () => {
    await publishPoster('/uk.jpg');
    await publishPoster('/uk2.jpg');
    await publishPoster('/uk.jpg');

    const chosen = await fixes.chosenImages();
    expect(chosen.map(({ path }) => path)).toEqual(['/en.jpg', '/uk.jpg', '/uk2.jpg']);
  });

  it('refuses a picture of another title and of the other kind', async () => {
    for (const value of ['/stranger.jpg', '/wide2.jpg']) {
      await expect(send(MEDIA_POSTER, { seen: '/en.jpg', value })).rejects.toMatchObject({
        code: ErrorCode.INVALID_FIX_VALUE,
        details: { problem: 'image_unknown' },
      });
    }
    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/en.jpg' });
  });

  it('works for a title without a poster', async () => {
    await fixes.showPosterAround('');
    const saved = await fixes.publish(MEDIA_POSTER, '/uk.jpg');

    expect(saved).not.toBeNull();
    await expect(fixes.shownPictures()).resolves.toMatchObject({ poster: '/uk.jpg' });
  });

  it('is not listed for a deleted title', async () => {
    await expect(fixes.titleImages.list(fixes.mediaItemId, 'poster')).resolves.toMatchObject({
      current: '/en.jpg',
      hasSourceFailed: false,
    });
    await fixes.softDelete();

    await expect(fixes.titleImages.list(fixes.mediaItemId, 'poster')).rejects.toMatchObject({
      code: ErrorCode.MEDIA_NOT_FOUND,
    });
  });

  it('keeps a separate backdrop for phones, which a sync never touches', async () => {
    await fixes.publish(MEDIA_MOBILE_BACKDROP, '/wide2.jpg');
    await expect(fixes.mobileBackdrop()).resolves.toBe('/wide2.jpg');
    await expect(fixes.titleImages.list(fixes.mediaItemId, 'backdrop')).resolves.toMatchObject({
      current: '/wide.jpg',
      currentMobile: '/wide2.jpg',
    });
    await expect(fixes.titleImages.list(fixes.mediaItemId, 'poster')).resolves.toMatchObject({
      currentMobile: null,
    });

    await fixes.sync(SEASONS, { ...FROM_TMDB, backdropPath: '/wide3.jpg' });
    await expect(fixes.mobileBackdrop()).resolves.toBe('/wide2.jpg');
    await expect(fixes.shownPictures()).resolves.toMatchObject({ backdrop: '/wide3.jpg' });

    await fixes.publish(MEDIA_MOBILE_BACKDROP, null);
    await expect(fixes.mobileBackdrop()).resolves.toBeNull();
  });

  it('publishes both backdrops of one form, also when they are the same picture', async () => {
    const saved = await fixes.directFixes.publish({
      place: place(),
      anchor: null,
      changes: [
        { field: MEDIA_BACKDROP, seen: '/wide.jpg', value: '/wide2.jpg' },
        { field: MEDIA_MOBILE_BACKDROP, seen: null, value: '/wide2.jpg' },
      ],
      clientKey: randomUUID(),
      actorId: fixes.userId,
    });
    expect(saved.map(({ field }) => field)).toEqual([MEDIA_BACKDROP, MEDIA_MOBILE_BACKDROP]);
    await expect(fixes.mobileBackdrop()).resolves.toBe('/wide2.jpg');
  });
});
