import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';

import { FixesDatabase } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const still = (path: string) => ({ path, width: 1920, height: 1080, episode: null });

describeWithDatabase('hidden stills on a migrated database', () => {
  let fixes: FixesDatabase;

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
  });

  beforeEach(async () => {
    fixes.sourceStills = ['/a.jpg', '/b.jpg', '/c.jpg'].map(still);
    await fixes.startMovie();
  });

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  const list = async () => {
    const { shown, hidden } = await fixes.stillFixes.list(fixes.mediaItemId);
    return { shown: shown.map(({ path }) => path), hidden: hidden.map(({ path }) => path) };
  };

  const change = (path: string, isHidden: boolean, expectedHeadSeq = 0, clientKey?: string) =>
    fixes.stillFixes.publish({
      mediaItemId: fixes.mediaItemId,
      path,
      isHidden,
      expectedHeadSeq,
      clientKey: clientKey ?? randomUUID(),
      actorId: fixes.userId,
    });

  it('hides stills one by one and shows one again', async () => {
    await change('/b.jpg', true);
    await change('/a.jpg', true);
    await expect(list()).resolves.toEqual({ shown: ['/c.jpg'], hidden: ['/a.jpg', '/b.jpg'] });
    expect((await fixes.hiddenStills())?.sort()).toEqual(['/a.jpg', '/b.jpg']);

    await expect(change('/b.jpg', false, 1)).resolves.toMatchObject({ seq: 2 });
    await expect(fixes.hiddenStills()).resolves.toEqual(['/a.jpg']);
    await change('/a.jpg', false, 1);
    await expect(fixes.hiddenStills()).resolves.toBeNull();
  });

  it('names who hid a still', async () => {
    await change('/b.jpg', true);
    const { hidden } = await fixes.stillFixes.list(fixes.mediaItemId);
    expect(hidden).toEqual([
      {
        ...still('/b.jpg'),
        headSeq: 1,
        changedBy: { username: `fixes_${fixes.userId}`, changedAt: expect.any(Date) },
      },
    ]);
  });

  it('answers a repeated request with the first change', async () => {
    const key = randomUUID();
    const first = await change('/b.jpg', true, 0, key);
    await expect(change('/b.jpg', true, 0, key)).resolves.toEqual(first);
    await expect(fixes.overrides()).resolves.toHaveLength(1);
  });

  it('lets only one of two people change a still, and nobody stop another still', async () => {
    const answers = await Promise.allSettled([
      change('/a.jpg', true),
      change('/a.jpg', true),
      change('/b.jpg', true),
    ]);
    expect(answers.filter(({ status }) => status === 'fulfilled')).toHaveLength(2);
    expect(answers.find(({ status }) => status === 'rejected')).toMatchObject({
      reason: { code: ErrorCode.HISTORY_CHANGED },
    });
    expect((await fixes.hiddenStills())?.sort()).toEqual(['/a.jpg', '/b.jpg']);
  });

  it('changes nothing for a still that already is as asked', async () => {
    await expect(change('/a.jpg', false)).resolves.toBeNull();
    await expect(fixes.overrides()).resolves.toEqual([]);
  });

  it('stays hidden through a sync and never enters the fields of texts', async () => {
    await change('/b.jpg', true);
    await fixes.publish(FixField.MEDIA_TITLE, 'Наша назва');
    await fixes.syncMovie({ title: 'New source title' });
    await expect(fixes.hiddenStills()).resolves.toEqual(['/b.jpg']);
    expect(fixes.drift).toEqual([]);
  });

  it('is reverted from the journal, and the revert can be reverted', async () => {
    const saved = await change('/b.jpg', true);
    const revert = (revisionId: string, expectedHeadSeq: number) =>
      fixes.revisionLog.revert({
        revisionId,
        expectedHeadSeq,
        reason: { code: null, note: null },
        actorId: fixes.userId,
      });
    const returned = await revert(saved?.revisionId ?? '', 1);
    await expect(fixes.hiddenStills()).resolves.toBeNull();
    await revert(returned.revisionId, 2);
    await expect(fixes.hiddenStills()).resolves.toEqual(['/b.jpg']);

    const { revisions } = await fixes.revisionLog.list({
      mediaItemId: fixes.mediaItemId,
      onlyReverted: false,
      search: null,
      afterId: null,
      limit: 10,
    });
    expect(revisions.map(({ still: changed }) => changed?.kind)).toEqual([
      'hidden',
      'returned',
      'hidden',
    ]);
    expect(revisions[0]).toMatchObject({ textBefore: null, textAfter: null, pictureAfter: null });
  });

  it('is repaired by the nightly check', async () => {
    await change('/b.jpg', true);
    await fixes.hideStillsAround(['/c.jpg']);
    await fixes.driftCheck.healAll();
    await expect(fixes.hiddenStills()).resolves.toEqual(['/b.jpg']);
  });

  it('does not hide a picture that the title does not have', async () => {
    await expect(change('/other.jpg', true)).rejects.toMatchObject({
      details: { problem: 'still_unknown' },
    });
  });
});
