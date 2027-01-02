import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { VideoLanguageEnum, VideoSiteEnum, VideoTypeEnum } from '@/common/enums/video.enum';
import { FixField, FixReason } from '@/modules/fixes/domain/constants/fix.constants';
import {
  TrailerAction,
  TrailerStatus,
  type TrailerActionType,
} from '@/modules/fixes/domain/constants/trailer.constants';
import type { NormalizedVideo } from '@/modules/shared/contracts';

import { FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const SEASONS = { 1: [sent(1, 'Pilot')] };
const EN = 'english0001';
const UK = 'ukrainian01';
const NEW = 'brandnew001';
const { ADD, EDIT, HIDE, SHOW } = TrailerAction;
const OURS = { name: 'Наша назва', language: 'uk' };

function video(key: string, language = VideoLanguageEnum.EN): NormalizedVideo {
  return {
    key,
    name: `Trailer ${key}`,
    site: VideoSiteEnum.YOUTUBE,
    type: VideoTypeEnum.TRAILER,
    official: true,
    language,
    country: 'US',
  };
}

const FROM_TMDB = [video(UK, VideoLanguageEnum.UK), video(EN)];

describeWithDatabase('trailers on a migrated database', () => {
  let fixes: FixesDatabase;

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
  });

  beforeEach(() => fixes.startShow(SEASONS, { videos: FROM_TMDB, originalLanguage: 'en' }));

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  const list = () => fixes.trailerFixes.list(fixes.mediaItemId);

  const headSeqOf = async (key: string): Promise<number> => {
    const { shown, hidden } = await list();
    return [...shown, ...hidden].find((trailer) => trailer.key === key)?.headSeq ?? 0;
  };

  const change = async (
    action: TrailerActionType,
    key: string,
    over: { expectedHeadSeq?: number; clientKey?: string; name?: string; language?: string } = {},
  ) =>
    fixes.trailerFixes.publish({
      mediaItemId: fixes.mediaItemId,
      key,
      action,
      expectedHeadSeq: over.expectedHeadSeq ?? (await headSeqOf(key)),
      clientKey: over.clientKey ?? randomUUID(),
      actorId: fixes.userId,
      ...OURS,
      ...over,
    });

  const publish = async (action: TrailerActionType, key: string) => {
    const { change: saved } = await change(action, key);
    if (!saved) throw new Error('Nothing was published');
    return saved;
  };

  const revert = (revisionId: string, expectedHeadSeq: number, actorId = fixes.userId) =>
    fixes.revisionLog.revert({
      revisionId,
      expectedHeadSeq,
      reason: { code: FixReason.OTHER, note: 'Помилка' },
      actorId,
    });

  const shownKeys = async () => ((await fixes.storedVideos()).videos ?? []).map(({ key }) => key);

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

  it('leaves the copy of the source empty until the first edit', async () => {
    await expect(fixes.storedVideos()).resolves.toEqual({ videos: FROM_TMDB, source: null });
    await change(SHOW, EN);
    await expect(fixes.storedVideos()).resolves.toEqual({ videos: FROM_TMDB, source: null });
    await expect(fixes.overrides()).resolves.toEqual([]);
    expect(fixes.refreshedPages).toEqual([]);
  });

  it('adds, renames and hides, and keeps what the source said', async () => {
    await publish(ADD, NEW);
    await publish(EDIT, EN);
    await publish(HIDE, UK);

    const { videos, source } = await fixes.storedVideos();
    expect(source).toEqual(FROM_TMDB);
    expect(videos).toEqual([
      { ...video(EN), ...OURS },
      { key: NEW, ...OURS, site: 'YouTube', type: 'Trailer', official: false },
    ]);
    const { shown, hidden } = await list();
    expect(shown).toMatchObject([
      { key: EN, isAdded: false, isEdited: true, headSeq: 1 },
      { key: NEW, isAdded: true, isEdited: false, headSeq: 1 },
    ]);
    expect(hidden).toMatchObject([
      { key: UK, changedBy: { username: `fixes_${fixes.userId}` }, headSeq: 1 },
    ]);
    const context = await fixes.directFixes.describe({
      mediaItemId: fixes.mediaItemId,
      address: null,
    });
    expect(context.trailerCount).toBe(2);
    expect(context.texts.map(({ field }) => field)).not.toContain(FixField.MEDIA_VIDEOS);
    expect(fixes.refreshedPages).toHaveLength(3);
  });

  it('keeps every edit through syncs and takes new trailers of the source', async () => {
    await publish(ADD, NEW);
    await publish(EDIT, EN);
    await publish(HIDE, UK);

    const fresh = video('fromsource1');
    await fixes.sync(SEASONS, { videos: [...FROM_TMDB, fresh], originalLanguage: 'en' });
    await fixes.sync(SEASONS, { videos: [...FROM_TMDB, fresh], originalLanguage: 'en' });

    await expect(shownKeys()).resolves.toEqual([EN, NEW, 'fromsource1']);
    expect((await fixes.storedVideos()).source).toEqual([...FROM_TMDB, fresh]);
    expect(fixes.drift).toEqual([]);
  });

  it('keeps an added trailer when the source loses its own or finds the same one', async () => {
    await publish(ADD, NEW);
    await publish(HIDE, EN);

    await fixes.sync(SEASONS, { videos: [], originalLanguage: 'en' });
    await expect(shownKeys()).resolves.toEqual([NEW]);
    expect((await list()).hidden).toEqual([]);

    await fixes.sync(SEASONS, { videos: [video(NEW), video(EN)], originalLanguage: 'en' });
    await expect(shownKeys()).resolves.toEqual([NEW]);
    expect((await list()).shown).toMatchObject([{ key: NEW, ...OURS, isAdded: true }]);
    expect((await list()).hidden).toMatchObject([{ key: EN }]);
  });

  it('survives an edit of another field, a stub and a sync of a title with our text', async () => {
    await publish(ADD, NEW);
    await fixes.publish(FixField.MEDIA_TITLE, 'Наша назва серіалу');
    await fixes.stub('Another name', `source-show-${fixes.tmdbId}`);
    await fixes.sync(SEASONS, { videos: FROM_TMDB, originalLanguage: 'en' });

    await expect(shownKeys()).resolves.toEqual([UK, NEW, EN]);
    await expect(fixes.title()).resolves.toMatchObject({ title: 'Наша назва серіалу' });
    expect((await fixes.storedVideos()).source).toEqual(FROM_TMDB);
  });

  it('returns exactly the source after every edit is reverted, also through a sync', async () => {
    const added = await publish(ADD, NEW);
    const renamed = await publish(EDIT, EN);
    await revert(renamed.revisionId, 1);
    await revert(added.revisionId, 1);
    await expect(fixes.storedVideos()).resolves.toEqual({ videos: FROM_TMDB, source: FROM_TMDB });

    const next = [video('fromsource1'), ...FROM_TMDB];
    await fixes.sync(SEASONS, { videos: next, originalLanguage: 'en' });
    await expect(fixes.storedVideos()).resolves.toEqual({ videos: next, source: next });

    await publish(HIDE, EN);
    await expect(shownKeys()).resolves.toEqual([UK, 'fromsource1']);
  });

  it('adds again after the first adding was reverted, in the same history', async () => {
    const first = await publish(ADD, NEW);
    await revert(first.revisionId, 1);
    const lookup = await fixes.trailerFixes.lookUp(fixes.mediaItemId, `https://youtu.be/${NEW}`);
    expect(lookup).toMatchObject({ status: TrailerStatus.NEW, headSeq: 2, name: `Video ${NEW}` });

    const { change: second } = await change(ADD, NEW, { expectedHeadSeq: lookup.headSeq });
    expect(second).toMatchObject({ overrideId: first.overrideId, seq: 3 });
    await expect(shownKeys()).resolves.toEqual([UK, NEW, EN]);
  });

  it('reverts a revert and tells the journal what each step did', async () => {
    const hidden = await publish(HIDE, EN);
    await expect(
      fixes.revisionLog.describe(hidden.revisionId, fixes.userId),
    ).resolves.toMatchObject({
      canRevert: true,
      needsReason: false,
      restoredTrailer: { name: `Trailer ${EN}`, language: 'en', isHidden: false },
    });
    const back = await revert(hidden.revisionId, 1);
    await expect(shownKeys()).resolves.toEqual([UK, EN]);
    await revert(back.revisionId, 2);
    await expect(shownKeys()).resolves.toEqual([UK]);

    const kinds = (await journal()).map(({ trailer, textBefore, textAfter, origin }) => ({
      kind: trailer?.kind,
      key: trailer?.key,
      texts: [textBefore, textAfter],
      origin,
    }));
    const texts = [null, null];
    expect(kinds).toEqual([
      { kind: 'hidden', key: EN, texts, origin: 'revert' },
      { kind: 'returned', key: EN, texts, origin: 'revert' },
      { kind: 'hidden', key: EN, texts, origin: 'direct' },
    ]);
  });

  it('needs a reason to revert another person and has nothing to return for a lost trailer', async () => {
    const renamed = await publish(EDIT, EN);
    const other = await fixes.addPerson();
    await fixes.sync(SEASONS, { videos: [FROM_TMDB[0]], originalLanguage: 'en' });

    await expect(fixes.revisionLog.describe(renamed.revisionId, other)).resolves.toMatchObject({
      needsReason: true,
      restoredTrailer: null,
    });
    await expect(
      fixes.revisionLog.revert({
        revisionId: renamed.revisionId,
        expectedHeadSeq: 1,
        reason: { code: null, note: null },
        actorId: other,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.REVERT_REASON_REQUIRED });
    await revert(renamed.revisionId, 1, other);
    await expect(shownKeys()).resolves.toEqual([UK]);
  });

  it('does not let two people overwrite one trailer, and lets them edit different ones', async () => {
    await publish(EDIT, EN);
    await expect(change(HIDE, EN, { expectedHeadSeq: 0 })).rejects.toMatchObject({
      code: ErrorCode.HISTORY_CHANGED,
    });
    await change(HIDE, UK, { expectedHeadSeq: 0 });
    await expect(shownKeys()).resolves.toEqual([EN]);
  });

  it('adds one trailer when the same form comes twice or two people send it at once', async () => {
    const clientKey = randomUUID();
    const [first, second] = await Promise.all([
      change(ADD, NEW, { clientKey, expectedHeadSeq: 0 }),
      change(ADD, NEW, { clientKey, expectedHeadSeq: 0 }),
    ]);
    expect(second.change).toEqual(first.change);
    await expect(journal()).resolves.toHaveLength(1);

    const answers = await Promise.allSettled([
      change(ADD, 'together001', { expectedHeadSeq: 0 }),
      change(ADD, 'together001', { expectedHeadSeq: 0 }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    await expect(shownKeys()).resolves.toEqual([UK, NEW, 'together001', EN]);
  });

  it('keeps an edit that meets a sync', async () => {
    await publish(EDIT, EN);
    await Promise.all([
      fixes.sync(SEASONS, { videos: FROM_TMDB, originalLanguage: 'en' }),
      change(ADD, NEW, { expectedHeadSeq: 0 }),
      fixes.sync(SEASONS, { videos: FROM_TMDB, originalLanguage: 'en' }),
    ]);

    await expect(shownKeys()).resolves.toEqual([UK, EN, NEW]);
    expect((await fixes.storedVideos()).source).toEqual(FROM_TMDB);
  });

  it('stops at the limit, also when a revert would return one more', async () => {
    const hidden = await publish(HIDE, EN);
    for (let index = 1; index <= 5; index += 1) await publish(ADD, `filler0000${index}`);

    await expect(change(ADD, NEW)).rejects.toMatchObject({
      details: { field: FixField.MEDIA_VIDEOS, problem: 'trailer_limit' },
    });
    await expect(change(SHOW, EN)).rejects.toMatchObject({
      details: { problem: 'trailer_limit' },
    });
    await expect(revert(hidden.revisionId, 1)).rejects.toMatchObject({
      code: ErrorCode.CANNOT_REVERT,
      details: { problem: 'trailer_limit' },
    });
    await expect(shownKeys()).resolves.toHaveLength(6);

    await publish(HIDE, UK);
    await revert(hidden.revisionId, 1);
    await expect(shownKeys()).resolves.toContain(EN);
  });

  it('puts our list back at night and asks for a fresh one', async () => {
    await publish(HIDE, EN);
    await fixes.writeVideosAround([video('stranger001'), ...FROM_TMDB]);

    await fixes.driftCheck.healAll();

    await expect(shownKeys()).resolves.toEqual([UK]);
    expect(fixes.drift).toEqual([1]);
    expect(fixes.resyncs).toEqual([expect.objectContaining({ tmdbId: fixes.tmdbId })]);
    fixes.resyncs.length = 0;
    fixes.drift.length = 0;
    await fixes.driftCheck.healAll();
    expect(fixes.resyncs).toEqual([]);
    expect(fixes.drift).toEqual([]);
  });

  it('gets our edits back after the protection was off', async () => {
    await publish(ADD, NEW);
    fixes.config.keepsOurTexts = false;
    const next = [video('fromsource1')];
    await fixes.sync(SEASONS, { videos: next, originalLanguage: 'en' });
    await expect(shownKeys()).resolves.toEqual(['fromsource1']);

    fixes.config.keepsOurTexts = true;
    await fixes.sync(SEASONS, { videos: next, originalLanguage: 'en' });
    await expect(shownKeys()).resolves.toEqual([NEW, 'fromsource1']);
  });

  it('works for a title without trailers and not for a deleted one', async () => {
    await fixes.sync(SEASONS, { originalLanguage: 'en' });
    await expect(fixes.storedVideos()).resolves.toEqual({ videos: null, source: null });
    await publish(ADD, NEW);
    await expect(shownKeys()).resolves.toEqual([NEW]);
    expect((await fixes.storedVideos()).source).toEqual([]);

    await fixes.softDelete();
    await expect(list()).rejects.toMatchObject({ code: ErrorCode.MEDIA_NOT_FOUND });
    await expect(change(HIDE, NEW, { expectedHeadSeq: 1 })).rejects.toMatchObject({
      code: ErrorCode.MEDIA_NOT_FOUND,
    });
  });
});
