import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type { IReviewThreadMuteRepository } from '@/modules/reviews/domain/repositories/review-thread-mute.repository.interface';

@Injectable()
export class DrizzleReviewThreadMuteRepository implements IReviewThreadMuteRepository {
  private readonly logger = new Logger(DrizzleReviewThreadMuteRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async mute(userId: string, reviewId: string): Promise<void> {
    return withDbError(
      'mute review thread',
      this.logger,
      async () => {
        await this.db
          .insert(schema.reviewThreadMutes)
          .values({ userId, reviewId })
          .onConflictDoNothing();
      },
      { userId, reviewId },
    );
  }

  async unmute(userId: string, reviewId: string): Promise<void> {
    return withDbError(
      'unmute review thread',
      this.logger,
      async () => {
        await this.db
          .delete(schema.reviewThreadMutes)
          .where(
            and(
              eq(schema.reviewThreadMutes.userId, userId),
              eq(schema.reviewThreadMutes.reviewId, reviewId),
            ),
          );
      },
      { userId, reviewId },
    );
  }

  async mutedReviewIds(userId: string, reviewIds: string[]): Promise<Set<string>> {
    if (reviewIds.length === 0) return new Set();
    return withDbError(
      'muted review threads',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ reviewId: schema.reviewThreadMutes.reviewId })
          .from(schema.reviewThreadMutes)
          .where(
            and(
              eq(schema.reviewThreadMutes.userId, userId),
              inArray(schema.reviewThreadMutes.reviewId, reviewIds),
            ),
          );
        return new Set(rows.map((row) => row.reviewId));
      },
      { userId, reviewIds: reviewIds.length },
    );
  }
}
