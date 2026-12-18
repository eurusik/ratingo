import { recordingDatabase } from '@/modules/user-actions/testing/recording-postgres.testing';

import { type ImportReviewQuery } from '../queries/import-review.query';

import { DrizzleImportCompletionRepository } from './drizzle-import-completion.repository';

const ACTIVE_SINCE = new Date('2026-12-14T12:00:00Z');
const CLAIMED_AT = new Date('2026-12-15T12:00:00Z');

function normalized(sqlText: string): string {
  return sqlText.replace(/\s+/g, ' ');
}

describe('DrizzleImportCompletionRepository', () => {
  it('claims only finished, unclaimed batches of a user with no import still running', async () => {
    const { db, queries } = recordingDatabase([[['batch-1'], ['batch-2']]]);
    const repo = new DrizzleImportCompletionRepository(db, {} as ImportReviewQuery);

    await expect(
      repo.claimFinishedBatches({
        userId: 'user-1',
        activeSince: ACTIVE_SINCE,
        claimedAt: CLAIMED_AT,
      }),
    ).resolves.toEqual(['batch-1', 'batch-2']);

    const [claim] = queries;
    const text = normalized(claim.sql);
    expect(text).toMatch(/^update "import_batches" set "review_notified_at" = \$1/);
    expect(text).toContain('"import_batches"."review_notified_at" is null');
    expect(text).toContain(
      'not exists (select "id" from "import_batches" "running_batch" where ("running_batch"."user_id" = "import_batches"."user_id"',
    );
    expect(text).toContain('"running_batch"."updated_at" >=');
    expect(claim.params).toEqual(expect.arrayContaining(['user-1', 'completed', 'processing']));
  });

  it('leaves batches that finished after the cutoff when one is given', async () => {
    const { db, queries } = recordingDatabase([[['batch-1']]]);
    const repo = new DrizzleImportCompletionRepository(db, {} as ImportReviewQuery);

    await repo.claimFinishedBatches({
      userId: 'user-1',
      activeSince: ACTIVE_SINCE,
      claimedAt: CLAIMED_AT,
      finishedBefore: CLAIMED_AT,
    });

    expect(normalized(queries[0].sql)).toContain('"import_batches"."updated_at" <');
  });

  it('skips users whose import is still running when it looks for finished imports', async () => {
    const { db, queries } = recordingDatabase([[['user-1']]]);
    const repo = new DrizzleImportCompletionRepository(db, {} as ImportReviewQuery);

    await expect(repo.findUsersWithFinishedBatches(ACTIVE_SINCE, CLAIMED_AT, 50)).resolves.toEqual([
      'user-1',
    ]);

    const text = normalized(queries[0].sql);
    expect(text).toMatch(/^select "user_id" from "import_batches"/);
    expect(text).toContain('group by "import_batches"."user_id" order by random()');
    expect(text).toContain('"import_batches"."updated_at" <');
    expect(text).toContain('not exists');
    expect(text).toContain('limit');
  });

  it('releases a claim by clearing the mark on the claimed batches only', async () => {
    const { db, queries } = recordingDatabase([[]]);
    const repo = new DrizzleImportCompletionRepository(db, {} as ImportReviewQuery);

    await repo.releaseClaim(['batch-1', 'batch-2']);

    expect(normalized(queries[0].sql)).toContain('set "review_notified_at" = $1');
    expect(queries[0].params).toEqual([null, 'batch-1', 'batch-2']);
  });

  it('does not touch the database for an empty claim', async () => {
    const { db, queries } = recordingDatabase();
    const repo = new DrizzleImportCompletionRepository(db, {} as ImportReviewQuery);

    await repo.releaseClaim([]);

    expect(queries).toHaveLength(0);
  });
});
