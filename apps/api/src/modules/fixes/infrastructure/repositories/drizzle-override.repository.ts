import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, count, eq, exists, gt, inArray, isNull, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type { FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';
import {
  OverrideState,
  type OverrideStateType,
} from '@/modules/fixes/domain/constants/override.constants';
import type { StoredTitle } from '@/modules/fixes/domain/entities/title-identity.entity';
import { healDriftedTexts } from '@/modules/fixes/domain/policies/drift.policy';
import type {
  HealedTitle,
  IOverrideRepository,
} from '@/modules/fixes/domain/repositories/override.repository.interface';

import { readCatalogTexts, writeCatalogTexts } from '../stores/catalog-texts.store';
import { loadOverrides, saveOverrides } from '../stores/overrides.store';
import { healStills } from '../stores/stills.store';
import { healTrailers } from '../stores/trailers.store';
import { lockTitle } from '../stores/transaction';

@Injectable()
export class DrizzleOverrideRepository implements IOverrideRepository {
  private readonly logger = new Logger(DrizzleOverrideRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  findTitlesWithOurTexts({
    after,
    limit,
  }: {
    after: string | null;
    limit: number;
  }): Promise<StoredTitle[]> {
    const ourTexts = this.db
      .select({ id: schema.catalogOverrides.id })
      .from(schema.catalogOverrides)
      .where(
        and(
          eq(schema.catalogOverrides.mediaItemId, schema.mediaItems.id),
          sql`${schema.catalogOverrides.state} = 'active'`,
        ),
      );
    return withDbError('find titles with our texts', this.logger, () =>
      this.db
        .select({
          mediaItemId: schema.mediaItems.id,
          type: schema.mediaItems.type,
          tmdbId: schema.mediaItems.tmdbId,
        })
        .from(schema.mediaItems)
        .where(
          and(
            exists(ourTexts),
            isNull(schema.mediaItems.deletedAt),
            after === null ? undefined : gt(schema.mediaItems.id, after),
          ),
        )
        .orderBy(schema.mediaItems.id)
        .limit(limit),
    );
  }

  healTitle(title: StoredTitle, now: Date): Promise<HealedTitle> {
    const { mediaItemId } = title;
    return withDbError(
      'heal drifted overrides',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await lockTitle(tx, title);
          const overrides = await loadOverrides(tx, mediaItemId);
          const { texts, episodes } = await readCatalogTexts(tx, mediaItemId, {
            withEpisodes: overrides.some(({ address }) => address !== null),
          });
          const healed = healDriftedTexts(overrides, texts, episodes, now);
          await saveOverrides(tx, healed.overrides, now);
          await writeCatalogTexts(tx, mediaItemId, healed.written);
          const healedTrailerIds = await healTrailers(tx, mediaItemId);
          const healedStillIds = await healStills(tx, mediaItemId);
          return {
            healedIds: [
              ...healed.overrides.map(({ id }) => id),
              ...healedTrailerIds,
              ...healedStillIds,
            ],
            sourceChangedIds: healed.sourceChangedIds,
            leftForSync: healed.leftForSync,
            needsResync: healedTrailerIds.length > 0,
          };
        }),
      { mediaItemId },
    );
  }

  async findSourceValues(
    mediaItemIds: readonly string[],
    field: FixFieldType,
  ): Promise<ReadonlyMap<string, string>> {
    if (mediaItemIds.length === 0) return new Map();
    const { mediaItemId, sourceValue, state } = schema.catalogOverrides;
    const rows = await withDbError('find source values under our texts', this.logger, () =>
      this.db
        .select({ mediaItemId, sourceValue })
        .from(schema.catalogOverrides)
        .where(
          and(
            inArray(mediaItemId, [...mediaItemIds]),
            eq(schema.catalogOverrides.field, field),
            eq(state, OverrideState.ACTIVE),
          ),
        ),
    );
    return new Map(
      rows.flatMap((row) =>
        row.mediaItemId !== null && row.sourceValue !== null
          ? [[row.mediaItemId, row.sourceValue]]
          : [],
      ),
    );
  }

  async countByState(state: OverrideStateType): Promise<number> {
    const [row] = await withDbError('count overrides', this.logger, () =>
      this.db
        .select({ total: count() })
        .from(schema.catalogOverrides)
        .where(eq(schema.catalogOverrides.state, state)),
    );
    return row.total;
  }
}
