import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { FixField, FixReason } from '@/modules/fixes/domain/constants/fix.constants';
import { OverrideState } from '@/modules/fixes/domain/constants/override.constants';
import type { EpisodeAddress } from '@/modules/fixes/domain/entities/episode-address.entity';
import type {
  DirectChange,
  SavedChange,
} from '@/modules/fixes/domain/repositories/fix.repository.interface';

import { at, FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const { EPISODE_TITLE, EPISODE_OVERVIEW, MEDIA_TITLE, MEDIA_OVERVIEW } = FixField;
const SUNDAE = sent(3, 'Sundae', { overview: 'Sydney eats.' });
const HONEYDEW = sent(4, 'Honeydew', { overview: 'Marcus challenges himself.' });
const FIRST = 'Маркус їде до Копенгагена.';
const SECOND = 'Маркус вчиться в Копенгагені.';
const THIRD = 'Маркус пече в Копенгагені.';
const NO_REASON = { code: null, note: null };

describeWithDatabase('direct fixes on a migrated database', () => {
  let fixes: FixesDatabase;

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
  });

  beforeEach(() => fixes.startShow({ 1: [SUNDAE, HONEYDEW] }));

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  const place = (address: EpisodeAddress | null = at(4)) => ({
    mediaItemId: fixes.mediaItemId,
    address,
  });

  const send = async (
    changes: DirectChange[],
    over: { clientKey?: string; address?: EpisodeAddress | null; actorId?: string } = {},
  ): Promise<SavedChange[]> => {
    const { address = at(4), clientKey = randomUUID(), actorId = fixes.userId } = over;
    const { anchor } = await fixes.directFixes.describe(place(address));
    return fixes.directFixes.publish({
      place: place(address),
      anchor,
      changes,
      clientKey,
      actorId,
    });
  };

  const publish = async (value: string | null): Promise<SavedChange> => {
    const saved = await fixes.publish(EPISODE_OVERVIEW, value, at(4));
    if (!saved) throw new Error('Nothing was published');
    return saved;
  };

  const revert = (
    change: Pick<SavedChange, 'revisionId'>,
    expectedHeadSeq: number,
    over: { actorId?: string; reason?: { code: 'inaccurate' | null; note: null } } = {},
  ): Promise<SavedChange> =>
    fixes.revisionLog.revert({
      revisionId: change.revisionId,
      expectedHeadSeq,
      reason: over.reason ?? NO_REASON,
      actorId: over.actorId ?? fixes.userId,
    });

  const overview = async (): Promise<string | null> => (await fixes.episode(at(4))).overview;

  const log = async (onlyReverted = false) => {
    const { revisions } = await fixes.revisionLog.list({
      mediaItemId: null,
      onlyReverted,
      search: String(fixes.userId),
      afterId: null,
      limit: 50,
    });
    return revisions.map(({ textAfter, isReverted }) => [textAfter, isReverted]);
  };

  describe('publishing a form', () => {
    it('saves the title and the overview together and remembers who wrote them', async () => {
      const saved = await send([
        { field: EPISODE_TITLE, seen: 'Honeydew', value: 'Диня' },
        { field: EPISODE_OVERVIEW, seen: HONEYDEW.overview ?? null, value: FIRST },
      ]);

      expect(saved.map(({ field, seq }) => [field, seq])).toEqual([
        [EPISODE_TITLE, 1],
        [EPISODE_OVERVIEW, 1],
      ]);
      await expect(fixes.episode(at(4))).resolves.toEqual({ title: 'Диня', overview: FIRST });
      const sentFixes = await fixes.fixesOfPerson();
      expect(new Set(sentFixes.map(({ submissionId }) => submissionId)).size).toBe(1);
      expect(sentFixes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: EPISODE_OVERVIEW,
            state: 'published',
            reviewMode: 'direct',
            baseValue: HONEYDEW.overview,
            baseOrigin: 'source',
            proposedValue: FIRST,
            decidedBy: fixes.userId,
            notifiedSeq: 1,
          }),
        ]),
      );
      expect(fixes.refreshedPages).toEqual([`source-show-${fixes.tmdbId}`]);
    });

    it('saves nothing when one of the texts has changed meanwhile', async () => {
      await publish(FIRST);

      await expect(
        send([
          { field: EPISODE_TITLE, seen: 'Honeydew', value: 'Диня' },
          { field: EPISODE_OVERVIEW, seen: HONEYDEW.overview ?? null, value: SECOND },
        ]),
      ).rejects.toMatchObject({ code: ErrorCode.VALUE_CHANGED });

      await expect(fixes.episode(at(4))).resolves.toEqual({ title: 'Honeydew', overview: FIRST });
      await expect(fixes.fixesOfPerson()).resolves.toHaveLength(1);
    });

    it('lets only one of two windows publish', async () => {
      const seen = HONEYDEW.overview ?? null;
      const results = await Promise.allSettled([
        send([{ field: EPISODE_OVERVIEW, seen, value: FIRST }]),
        send([{ field: EPISODE_OVERVIEW, seen, value: SECOND }]),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      await expect(fixes.overrides()).resolves.toHaveLength(1);
    });

    it('answers a repeated request with what the first one saved', async () => {
      const clientKey = randomUUID();
      const changes = [{ field: EPISODE_OVERVIEW, seen: HONEYDEW.overview ?? null, value: FIRST }];
      const first = await send(changes, { clientKey });

      await expect(send(changes, { clientKey })).resolves.toEqual(first);
      await expect(fixes.fixesOfPerson()).resolves.toHaveLength(1);
    });

    it('refuses a form that was opened for another episode', async () => {
      const { anchor } = await fixes.directFixes.describe(place());
      await fixes.sync({ 1: [SUNDAE, sent(4, 'Special'), { ...HONEYDEW, number: 5 }] });

      await expect(
        fixes.directFixes.publish({
          place: place(),
          anchor,
          changes: [{ field: EPISODE_OVERVIEW, seen: null, value: FIRST }],
          clientKey: randomUUID(),
          actorId: fixes.userId,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.TARGET_CHANGED });
      await expect(fixes.overrides()).resolves.toEqual([]);
    });

    it.each([
      ['an empty title', { field: MEDIA_TITLE, seen: 'Source show', value: ' ' }, null, 'empty'],
      ['no title', { field: MEDIA_TITLE, seen: 'Source show', value: null }, null, 'not_clearable'],
      ['a link', { field: EPISODE_OVERVIEW, seen: null, value: 'bit.ly/x' }, at(4), 'has_contacts'],
      [
        'a field of an episode',
        { field: EPISODE_TITLE, seen: null, value: 'А' },
        null,
        'wrong_place',
      ],
    ])('refuses %s', async (_, change, address, problem) => {
      await expect(send([change], { address })).rejects.toMatchObject({
        code: ErrorCode.INVALID_FIX_VALUE,
        details: { problem },
      });
    });

    it('lets a long text of the source be corrected without cutting it', async () => {
      const long = 'a'.repeat(700);
      await fixes.sync({ 1: [SUNDAE, HONEYDEW] }, { overview: long });

      await send([{ field: MEDIA_OVERVIEW, seen: long, value: `б${long.slice(1)}` }], {
        address: null,
      });
      await expect(
        send([{ field: MEDIA_OVERVIEW, seen: `б${long.slice(1)}`, value: `${long}аа` }], {
          address: null,
        }),
      ).rejects.toMatchObject({ details: { problem: 'too_long' } });
    });
  });

  describe('what can be fixed', () => {
    it('shows the source under our text and who wrote ours', async () => {
      await publish(FIRST);

      const { texts } = await fixes.directFixes.describe(place());

      expect(texts).toEqual([
        {
          field: EPISODE_TITLE,
          text: 'Honeydew',
          sourceText: 'Honeydew',
          isOurs: false,
          changedBy: null,
        },
        {
          field: EPISODE_OVERVIEW,
          text: FIRST,
          sourceText: HONEYDEW.overview,
          isOurs: true,
          changedBy: { username: `fixes_${fixes.userId}`, changedAt: expect.any(Date) },
        },
      ]);
    });
  });

  describe('reverting', () => {
    it('returns the text of the source as it is now', async () => {
      const first = await publish(FIRST);
      await fixes.sync({ 1: [SUNDAE, { ...HONEYDEW, overview: 'Marcus bakes.' }] });

      await revert(first, 1);

      await expect(overview()).resolves.toBe('Marcus bakes.');
      await expect(fixes.overrides()).resolves.toMatchObject([
        { state: OverrideState.RELEASED, value: null, headSeq: 2 },
      ]);
      await expect(fixes.fixesOfPerson()).resolves.toMatchObject([
        { state: 'reverted', decisionSeq: 2, notifiedSeq: 2 },
      ]);
    });

    it('removes newer changes too and shows them first', async () => {
      const first = await publish(FIRST);
      await publish(SECOND);
      await publish(THIRD);

      const details = await fixes.revisionLog.describe(first.revisionId, fixes.userId);
      expect(details).toMatchObject({ headSeq: 3, canRevert: true, needsReason: false });
      expect(details.laterChanges.map(({ textAfter }) => textAfter)).toEqual([SECOND, THIRD]);

      await revert(first, 3);

      await expect(overview()).resolves.toBe(HONEYDEW.overview);
      await expect(log()).resolves.toEqual([
        [HONEYDEW.overview, false],
        [THIRD, true],
        [SECOND, true],
        [FIRST, true],
      ]);
      await expect(log(true)).resolves.toHaveLength(3);
    });

    it('can be undone', async () => {
      await publish(FIRST);
      const second = await publish(SECOND);
      const undo = await revert(second, 2);
      await expect(overview()).resolves.toBe(FIRST);

      await revert(undo, 3);

      await expect(overview()).resolves.toBe(SECOND);
      await expect(log()).resolves.toEqual([
        [SECOND, false],
        [FIRST, true],
        [SECOND, false],
        [FIRST, false],
      ]);
      const states = (await fixes.fixesOfPerson()).map(({ state }) => state);
      expect(states).toEqual(['published', 'published']);
    });

    it('refuses when there is a newer change or the change is reverted already', async () => {
      const first = await publish(FIRST);
      await publish(SECOND);

      await expect(revert(first, 1)).rejects.toMatchObject({ code: ErrorCode.HISTORY_CHANGED });
      await revert(first, 2);
      await expect(revert(first, 3)).rejects.toMatchObject({ code: ErrorCode.ALREADY_REVERTED });
      await expect(revert({ revisionId: randomUUID() }, 1)).rejects.toMatchObject({
        code: ErrorCode.RESOURCE_NOT_FOUND,
      });
    });

    it('asks for a reason only for a text of another person', async () => {
      const first = await publish(FIRST);
      const other = await fixes.addPerson();

      await expect(fixes.revisionLog.describe(first.revisionId, other)).resolves.toMatchObject({
        needsReason: true,
      });
      await expect(revert(first, 1, { actorId: other })).rejects.toMatchObject({
        code: ErrorCode.REVERT_REASON_REQUIRED,
      });
      await expect(overview()).resolves.toBe(FIRST);

      const reason = { code: FixReason.INACCURATE, note: null };
      await revert(first, 1, { actorId: other, reason });
      await expect(fixes.fixesOfPerson()).resolves.toMatchObject([
        { state: 'reverted', reasonCode: 'inaccurate', decidedBy: other, notifiedSeq: 1 },
      ]);
    });

    it('changes only the kept text while the episode is hidden', async () => {
      await publish(FIRST);
      const second = await publish(SECOND);
      await fixes.sync({ 1: [SUNDAE] });
      const [hidden] = await fixes.overrides();
      expect(hidden).toMatchObject({ state: OverrideState.DETACHED, value: SECOND });

      await revert(second, hidden.headSeq);
      await expect(fixes.overrides()).resolves.toMatchObject([
        { state: OverrideState.DETACHED, value: FIRST },
      ]);

      await fixes.sync({ 1: [SUNDAE, HONEYDEW] });
      await expect(overview()).resolves.toBe(FIRST);
    });

    it('does not touch another episode that took the number', async () => {
      const first = await publish(FIRST);
      fixes.config.keepsOurTexts = false;
      await fixes.sync({
        1: [SUNDAE, sent(4, 'Special', { overview: 'Спецвипуск.' }), { ...HONEYDEW, number: 5 }],
      });

      await expect(revert(first, 1)).rejects.toMatchObject({ code: ErrorCode.TARGET_CHANGED });
      await expect(overview()).resolves.toBe('Спецвипуск.');
    });

    it('keeps the text of the source through the next sync', async () => {
      const first = await publish(FIRST);
      await revert(first, 1);
      await fixes.sync({ 1: [SUNDAE, { ...HONEYDEW, overview: 'Marcus rests.' }] });

      await expect(overview()).resolves.toBe('Marcus rests.');
      expect(fixes.drift).toEqual([]);
    });
  });

  describe('the list of changes', () => {
    it('goes page by page without gaps, repeats or deleted titles', async () => {
      for (const text of [FIRST, SECOND, THIRD]) await publish(text);
      await send(
        [
          { field: MEDIA_TITLE, seen: 'Source show', value: 'Ведмідь' },
          { field: MEDIA_OVERVIEW, seen: 'Source overview', value: 'Про кухню.' },
        ],
        { address: null },
      );
      const query = { mediaItemId: null, onlyReverted: false, search: 'ведмідь', limit: 2 };
      const texts: (string | null)[] = [];
      let afterId: string | null = null;
      do {
        const page = await fixes.revisionLog.list({ ...query, afterId });
        texts.push(
          ...page.revisions
            .filter(({ title }) => title.id === fixes.mediaItemId)
            .map(({ textAfter }) => textAfter),
        );
        afterId = page.nextId;
      } while (afterId !== null);

      expect(texts).toHaveLength(5);
      expect(texts.slice(2)).toEqual([THIRD, SECOND, FIRST]);
      expect(new Set(texts.slice(0, 2))).toEqual(new Set(['Ведмідь', 'Про кухню.']));

      await fixes.softDelete();
      await expect(log()).resolves.toEqual([]);
    });

    it('shows one title with its episodes and nothing for another title', async () => {
      await publish(FIRST);
      await send([{ field: MEDIA_TITLE, seen: 'Source show', value: 'Ведмідь' }], {
        address: null,
      });
      const listOf = async (mediaItemId: string, limit = 50) => {
        const { revisions } = await fixes.revisionLog.list({
          mediaItemId,
          onlyReverted: false,
          search: null,
          afterId: null,
          limit,
        });
        return revisions.map(({ textAfter }) => textAfter);
      };

      await expect(listOf(fixes.mediaItemId)).resolves.toEqual(['Ведмідь', FIRST]);
      await expect(listOf(fixes.mediaItemId, 1)).resolves.toEqual(['Ведмідь']);
      await expect(listOf(randomUUID())).resolves.toEqual([]);
    });
  });
});
