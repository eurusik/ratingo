import { Inject, Injectable, Logger } from '@nestjs/common';

import { inArray, type SQL, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type CommunityRatingSyncResult,
  type ICommunityRatingRepository,
} from '@/modules/stats/domain/repositories/community-rating.repository.interface';

const EVERY_TITLE = sql`TRUE`;

@Injectable()
export class DrizzleCommunityRatingRepository implements ICommunityRatingRepository {
  private readonly logger = new Logger(DrizzleCommunityRatingRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async syncWithUserRatings(mediaItemIds: readonly string[]): Promise<CommunityRatingSyncResult> {
    if (mediaItemIds.length === 0) return { updated: 0, reset: 0 };

    return this.sync(
      inArray(schema.userMediaState.mediaItemId, [...mediaItemIds]),
      inArray(schema.mediaStats.mediaItemId, [...mediaItemIds]),
    );
  }

  async syncAllWithUserRatings(): Promise<CommunityRatingSyncResult> {
    return this.sync(EVERY_TITLE, EVERY_TITLE);
  }

  private async sync(ratingsScope: SQL, statsScope: SQL): Promise<CommunityRatingSyncResult> {
    return withDbError('sync community ratings', this.logger, async () => ({
      updated: await this.writeChangedAverages(ratingsScope),
      reset: await this.resetTitlesWithoutRatings(statsScope),
    }));
  }

  private async writeChangedAverages(scope: SQL): Promise<number> {
    const changed = await this.db.execute(sql`
      INSERT INTO media_stats (media_item_id, community_average_rating, community_rating_count)
      SELECT
        user_media_state.media_item_id,
        ROUND(AVG(user_media_state.rating)::numeric, 2)::double precision,
        COUNT(*)::int
      FROM user_media_state
      WHERE user_media_state.rating IS NOT NULL AND ${scope}
      GROUP BY user_media_state.media_item_id
      ORDER BY user_media_state.media_item_id
      ON CONFLICT (media_item_id) DO UPDATE SET
        community_average_rating = EXCLUDED.community_average_rating,
        community_rating_count = EXCLUDED.community_rating_count
      WHERE media_stats.community_average_rating IS DISTINCT FROM EXCLUDED.community_average_rating
        OR media_stats.community_rating_count IS DISTINCT FROM EXCLUDED.community_rating_count
      RETURNING media_item_id
    `);
    return changed.length;
  }

  private async resetTitlesWithoutRatings(scope: SQL): Promise<number> {
    const reset = await this.db.execute(sql`
      UPDATE media_stats
      SET community_average_rating = 0, community_rating_count = 0
      WHERE media_stats.community_rating_count > 0
        AND ${scope}
        AND NOT EXISTS (
          SELECT 1 FROM user_media_state
          WHERE user_media_state.media_item_id = media_stats.media_item_id
            AND user_media_state.rating IS NOT NULL
        )
      RETURNING media_item_id
    `);
    return reset.length;
  }
}
