import { parseArgs } from 'node:util';

import { type ConfigService } from '@nestjs/config';

import { Queue } from 'bullmq';

import { buildRedisConnectionOptions } from '@/common/infrastructure/redis/redis-connection';
import {
  BACKFILL_REVIEW_REPLY_NOTIFICATIONS_JOB,
  REVIEW_REPLY_BACKFILL_DEFAULTS,
  USER_NOTIFICATIONS_QUEUE,
  type BackfillReviewReplyNotificationsJobData,
} from '@/modules/shared/contracts';

const FAILED_JOB_RETENTION_SECONDS = 604_800;

function positiveDays(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1) {
    throw new Error(`--${name} must be a positive whole number of days`);
  }
  return days;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'since-days': { type: 'string' },
      'unread-days': { type: 'string' },
    },
  });
  const data = {
    sinceDays: positiveDays(
      values['since-days'],
      REVIEW_REPLY_BACKFILL_DEFAULTS.sinceDays,
      'since-days',
    ),
    unreadDays: positiveDays(
      values['unread-days'],
      REVIEW_REPLY_BACKFILL_DEFAULTS.unreadDays,
      'unread-days',
    ),
  } satisfies BackfillReviewReplyNotificationsJobData;

  const env = { get: (key: string) => process.env[key] } as unknown as ConfigService;
  const queue = new Queue(USER_NOTIFICATIONS_QUEUE, {
    connection: buildRedisConnectionOptions(env),
  });
  try {
    const job = await queue.add(BACKFILL_REVIEW_REPLY_NOTIFICATIONS_JOB, data, {
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: { age: FAILED_JOB_RETENTION_SECONDS },
    });
    process.stdout.write(
      `${JSON.stringify({ message: 'review.reply.backfill_enqueued', jobId: job.id, ...data })}\n`,
    );
  } finally {
    await queue.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
