import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, between, eq, inArray, isNull, or } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ImageMapper } from '@/common/mappers/image.mapper';
import { type ExternalRatings } from '@/common/types';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';
import {
  type RiseFallItem,
  type RiseFallMediaType,
} from '@/modules/insights/domain/models/rise-fall.model';
import {
  type MovementTargets,
  movementWatchersOf,
  snapshotRangesOf,
  type TitleWatchersPoint,
} from '@/modules/insights/domain/policies/movement-snapshots.policy';
import { type InsightsRepository } from '@/modules/insights/domain/repositories/insights.repository.interface';

// Fallers filtering thresholds
const MIN_PREV_GROWTH = 100;
const MAX_DROP_PERCENT = -10;
const PERCENT_MULTIPLIER = 100;

/**
 * Drizzle implementation of insights repository.
 *
 * Provides read-only analytical queries used for trends and movements,
 * aggregating watcher snapshots over configurable time windows.
 */
@Injectable()
export class DrizzleInsightsRepository implements InsightsRepository {
  private readonly logger = new Logger(DrizzleInsightsRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async getMovements(
    targets: MovementTargets,
    limit: number,
  ): Promise<{ risers: RiseFallItem[]; fallers: RiseFallItem[] }> {
    return withDbError('get insights movements', this.logger, async () => {
      const watchers = movementWatchersOf(await this.findPoints(targets), targets);
      const titles = new Map(
        (await this.findMedia([...watchers.keys()])).map((title) => [title.id, title]),
      );

      const items: RiseFallItem[] = [];

      for (const [mediaItemId, { tNow, tPrev, tPrev2 }] of watchers) {
        const media = titles.get(mediaItemId);
        if (media === undefined) continue;

        const growthCurrent = tNow - tPrev;
        const growthPrev = tPrev - tPrev2;
        const delta = growthCurrent - growthPrev;

        let deltaPercent: number | null = null;
        if (growthPrev !== 0) {
          deltaPercent = (delta / Math.abs(growthPrev)) * PERCENT_MULTIPLIER;
        }

        // Identify new entrants (no growth in previous window, but growth now)
        const isNewInTrends = growthPrev === 0 && growthCurrent > 0;

        items.push({
          id: media.id,
          mediaItemId: media.id,
          type: media.type as RiseFallMediaType,
          slug: media.slug,
          title: media.title,
          originalTitle: media.originalTitle,
          poster: ImageMapper.toPoster(media.posterPath),
          backdrop: ImageMapper.toBackdrop(media.backdropPath),
          stats: {
            deltaWatchers: delta,
            deltaPercent: deltaPercent !== null ? Number(deltaPercent.toFixed(1)) : null,
            currentWatchers: tNow,
            growthCurrent,
            growthPrev,
            isNewInTrends,
          },
          externalRatings: {
            tmdb: {
              rating: Number(media.rating),
              voteCount: Number(media.voteCount),
            },
          } as ExternalRatings,
        });
      }

      // Separate Risers & Fallers and Sort
      const risers = items
        .filter((i) => i.stats.deltaWatchers > 0)
        .sort((a, b) => b.stats.deltaWatchers - a.stats.deltaWatchers)
        .slice(0, limit);

      const fallers = items
        .filter((i) => {
          if (i.stats.deltaWatchers >= 0) return false;

          if (i.stats.growthPrev < MIN_PREV_GROWTH) return false;
          if ((i.stats.deltaPercent ?? 0) > MAX_DROP_PERCENT) return false;

          return true;
        })
        .sort((a, b) => a.stats.deltaWatchers - b.stats.deltaWatchers)
        .slice(0, limit);

      return { risers, fallers };
    });
  }

  private findPoints(targets: MovementTargets): Promise<TitleWatchersPoint[]> {
    const { mediaWatchersSnapshots: snapshots } = schema;
    return this.db
      .select({
        mediaItemId: snapshots.mediaItemId,
        snapshotDate: snapshots.snapshotDate,
        totalWatchers: snapshots.totalWatchers,
      })
      .from(snapshots)
      .innerJoin(schema.mediaItems, eq(snapshots.mediaItemId, schema.mediaItems.id))
      .innerJoin(schema.catalogPolicies, eq(schema.catalogPolicies.isActive, true))
      .innerJoin(
        schema.mediaCatalogEvaluations,
        and(
          eq(schema.mediaItems.id, schema.mediaCatalogEvaluations.mediaItemId),
          eq(schema.mediaCatalogEvaluations.policyVersion, schema.catalogPolicies.version),
        ),
      )
      .where(
        and(
          eq(snapshots.region, 'global'),
          or(
            ...snapshotRangesOf(targets).map((range) =>
              between(snapshots.snapshotDate, range.from, range.to),
            ),
          ),
          isNull(schema.mediaItems.deletedAt),
          eq(schema.mediaCatalogEvaluations.status, EligibilityStatus.ELIGIBLE),
          eq(schema.mediaCatalogEvaluations.context, EvaluationContext.TRENDING),
        ),
      );
  }

  private findMedia(ids: readonly string[]): Promise<MovementMedia[]> {
    if (ids.length === 0) {
      return Promise.resolve([]);
    }
    const { mediaItems } = schema;
    return this.db
      .select({
        id: mediaItems.id,
        type: mediaItems.type,
        slug: mediaItems.slug,
        title: mediaItems.title,
        originalTitle: mediaItems.originalTitle,
        posterPath: mediaItems.posterPath,
        backdropPath: mediaItems.backdropPath,
        rating: mediaItems.rating,
        voteCount: mediaItems.voteCount,
      })
      .from(mediaItems)
      .where(inArray(mediaItems.id, [...ids]));
  }
}

type MovementMedia = Pick<
  typeof schema.mediaItems.$inferSelect,
  | 'id'
  | 'type'
  | 'slug'
  | 'title'
  | 'originalTitle'
  | 'posterPath'
  | 'backdropPath'
  | 'rating'
  | 'voteCount'
>;
