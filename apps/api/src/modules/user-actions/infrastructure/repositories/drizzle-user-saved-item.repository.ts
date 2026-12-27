import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { type MediaType } from '@/common/enums/media-type.enum';
import { ImageMapper } from '@/common/mappers/image.mapper';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type ScopedTitleSearch,
  scopedTitleSearch,
  titleSearchMatchedName,
  titleSearchOrder,
  titleSearchRelevance,
} from '@/modules/shared/title-search';
import {
  type UserSavedItem,
  type SavedItemList,
} from '@/modules/user-actions/domain/entities/user-saved-item.entity';
import {
  type IUserSavedItemRepository,
  type UpsertSavedItemData,
  type SavedItemListFilters,
  type SavedItemWithMedia,
} from '@/modules/user-actions/domain/repositories/user-saved-item.repository.interface';

const savedItemsFrom = sql`${schema.userSavedItems} INNER JOIN ${schema.mediaItems} ON ${schema.mediaItems.id} = ${schema.userSavedItems.mediaItemId}`;

function savedItemsScope(
  userId: string,
  list: SavedItemList,
  type: SavedItemListFilters['type'],
): SQL | undefined {
  return and(
    eq(schema.userSavedItems.userId, userId),
    eq(schema.userSavedItems.list, list),
    isNull(schema.mediaItems.deletedAt),
    ...(type ? [eq(schema.mediaItems.type, type)] : []),
  );
}

async function savedItemsWhere(
  db: PostgresJsDatabase<typeof schema>,
  userId: string,
  list: SavedItemList,
  { type, search }: SavedItemListFilters,
): Promise<ScopedTitleSearch> {
  return scopedTitleSearch(
    db,
    { from: savedItemsFrom, where: savedItemsScope(userId, list, type) },
    search,
  );
}

/**
 * Drizzle implementation of user saved item repository.
 */
@Injectable()
export class DrizzleUserSavedItemRepository implements IUserSavedItemRepository {
  private readonly logger = new Logger(DrizzleUserSavedItemRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  /**
   * Upserts a saved item.
   *
   * @param {UpsertSavedItemData} data - Upsert payload
   * @returns {Promise<UserSavedItem>} Persisted item
   */
  async upsert(data: UpsertSavedItemData): Promise<UserSavedItem> {
    return withDbError(
      'upsert saved item',
      this.logger,
      async () => {
        const [row] = await this.db
          .insert(schema.userSavedItems)
          .values({
            userId: data.userId,
            mediaItemId: data.mediaItemId,
            list: data.list,
            reasonKey: data.reasonKey ?? null,
          })
          .onConflictDoUpdate({
            target: [
              schema.userSavedItems.userId,
              schema.userSavedItems.mediaItemId,
              schema.userSavedItems.list,
            ],
            set: {
              updatedAt: new Date(),
              reasonKey: data.reasonKey ?? null,
            },
          })
          .returning();
        return this.mapRow(row);
      },
      { userId: data.userId, mediaItemId: data.mediaItemId, list: data.list },
    );
  }

  /**
   * Removes a saved item.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @param {SavedItemList} list - List type
   * @returns {Promise<boolean>} True if deleted
   */
  async remove(userId: string, mediaItemId: string, list: SavedItemList): Promise<boolean> {
    return withDbError(
      'remove saved item',
      this.logger,
      async () => {
        const result = await this.db
          .delete(schema.userSavedItems)
          .where(
            and(
              eq(schema.userSavedItems.userId, userId),
              eq(schema.userSavedItems.mediaItemId, mediaItemId),
              eq(schema.userSavedItems.list, list),
            ),
          )
          .returning({ id: schema.userSavedItems.id });
        return result.length > 0;
      },
      { userId, mediaItemId, list },
    );
  }

  /**
   * Finds a saved item.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @param {SavedItemList} list - List type
   * @returns {Promise<UserSavedItem | null>} Item or null
   */
  async findOne(
    userId: string,
    mediaItemId: string,
    list: SavedItemList,
  ): Promise<UserSavedItem | null> {
    return withDbError(
      'find saved item',
      this.logger,
      async () => {
        const row = firstOrUndefined(
          await this.db
            .select()
            .from(schema.userSavedItems)
            .where(
              and(
                eq(schema.userSavedItems.userId, userId),
                eq(schema.userSavedItems.mediaItemId, mediaItemId),
                eq(schema.userSavedItems.list, list),
              ),
            )
            .limit(1),
        );
        return row ? this.mapRow(row) : null;
      },
      { userId, mediaItemId, list },
    );
  }

  /**
   * Checks if item is saved in any list.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<SavedItemList[]>} Lists where item is saved
   */
  async findListsForMedia(userId: string, mediaItemId: string): Promise<SavedItemList[]> {
    return withDbError(
      'find lists for media',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ list: schema.userSavedItems.list })
          .from(schema.userSavedItems)
          .where(
            and(
              eq(schema.userSavedItems.userId, userId),
              eq(schema.userSavedItems.mediaItemId, mediaItemId),
            ),
          );
        return rows.map((r) => r.list as SavedItemList);
      },
      { userId, mediaItemId },
    );
  }

  /**
   * Lists saved items with media summary and active subscription triggers.
   *
   * @param {string} userId - User identifier
   * @param {SavedItemList} list - List type
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @param {SavedItemListFilters} filters - Media type and title search
   * @returns {Promise<SavedItemWithMedia[]>} Items with media and subscription triggers
   */
  async listWithMedia(
    userId: string,
    list: SavedItemList,
    limit = DEFAULT_PAGE_SIZE,
    offset = 0,
    filters: SavedItemListFilters = {},
  ): Promise<SavedItemWithMedia[]> {
    return withDbError(
      'list saved items with media',
      this.logger,
      async () => {
        const { where, effectiveSearch } = await savedItemsWhere(this.db, userId, list, filters);
        // Subquery to aggregate active subscription triggers per media item
        const subscriptionTriggersSubquery = this.db
          .select({
            mediaItemId: schema.userSubscriptions.mediaItemId,
            triggers: sql<string[] | null>`array_agg(${schema.userSubscriptions.trigger})`.as(
              'triggers',
            ),
          })
          .from(schema.userSubscriptions)
          .where(
            and(
              eq(schema.userSubscriptions.userId, userId),
              eq(schema.userSubscriptions.isActive, true),
            ),
          )
          .groupBy(schema.userSubscriptions.mediaItemId)
          .as('sub_triggers');

        const rows = await this.db
          .select({
            item: schema.userSavedItems,
            media: {
              id: schema.mediaItems.id,
              type: schema.mediaItems.type,
              title: schema.mediaItems.title,
              slug: schema.mediaItems.slug,
              posterPath: schema.mediaItems.posterPath,
              releaseDate: schema.mediaItems.releaseDate,
              qualityScore: schema.mediaStats.qualityScore,
            },
            triggers: subscriptionTriggersSubquery.triggers,
            state: schema.userMediaState.state,
            rating: schema.userMediaState.rating,
            matchedAlternativeTitle: titleSearchMatchedName(effectiveSearch),
            searchRelevance: titleSearchRelevance(effectiveSearch),
          })
          .from(schema.userSavedItems)
          .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.userSavedItems.mediaItemId))
          .leftJoin(schema.mediaStats, eq(schema.mediaStats.mediaItemId, schema.mediaItems.id))
          .leftJoin(
            subscriptionTriggersSubquery,
            eq(subscriptionTriggersSubquery.mediaItemId, schema.userSavedItems.mediaItemId),
          )
          .leftJoin(
            schema.userMediaState,
            and(
              eq(schema.userMediaState.userId, schema.userSavedItems.userId),
              eq(schema.userMediaState.mediaItemId, schema.userSavedItems.mediaItemId),
            ),
          )
          .where(where)
          .orderBy(
            ...(effectiveSearch ? titleSearchOrder() : []),
            desc(schema.userSavedItems.createdAt),
            desc(schema.userSavedItems.id),
          )
          .limit(limit)
          .offset(offset);

        return rows.map((r) => ({
          ...this.mapRow(r.item),
          mediaSummary: {
            id: r.media.id,
            type: r.media.type as MediaType,
            title: r.media.title,
            slug: r.media.slug,
            poster: ImageMapper.toPoster(r.media.posterPath),
            releaseDate: r.media.releaseDate,
            qualityScore: r.media.qualityScore,
            ...(effectiveSearch
              ? {
                  matchedAlternativeTitle: r.matchedAlternativeTitle,
                  searchRelevance: r.searchRelevance === null ? null : Number(r.searchRelevance),
                }
              : {}),
          },
          activeSubscriptionTriggers: r.triggers ?? [],
          state: r.state,
          rating: r.rating,
        }));
      },
      { userId, list },
    );
  }

  /**
   * Counts saved items in a list.
   *
   * @param {string} userId - User identifier
   * @param {SavedItemList} list - List type
   * @param {SavedItemListFilters} filters - Media type and title search
   * @returns {Promise<number>} Count
   */
  async count(
    userId: string,
    list: SavedItemList,
    filters: SavedItemListFilters = {},
  ): Promise<number> {
    return withDbError(
      'count saved items',
      this.logger,
      async () => {
        const { where } = await savedItemsWhere(this.db, userId, list, filters);
        const row = firstOrUndefined(
          await this.db
            .select({ count: sql<number>`count(*)` })
            .from(schema.userSavedItems)
            .innerJoin(
              schema.mediaItems,
              eq(schema.mediaItems.id, schema.userSavedItems.mediaItemId),
            )
            .where(where),
        );
        return Number(row?.count ?? 0);
      },
      { userId, list },
    );
  }

  /**
   * Gets lists for multiple media items in batch.
   *
   * @param {string} userId - User identifier
   * @param {string[]} mediaItemIds - Media item identifiers
   * @returns {Promise<Map<string, SavedItemList[]>>} Map of mediaItemId to lists
   */
  async findListsForMediaBatch(
    userId: string,
    mediaItemIds: string[],
  ): Promise<Map<string, SavedItemList[]>> {
    if (mediaItemIds.length === 0) {
      return new Map();
    }

    return withDbError(
      'get batch save status',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            mediaItemId: schema.userSavedItems.mediaItemId,
            list: schema.userSavedItems.list,
          })
          .from(schema.userSavedItems)
          .where(
            and(
              eq(schema.userSavedItems.userId, userId),
              sql`${schema.userSavedItems.mediaItemId} = ANY(ARRAY[${sql.join(
                mediaItemIds.map((id) => sql`${id}::uuid`),
                sql`, `,
              )}])`,
            ),
          );

        const result = new Map<string, SavedItemList[]>();
        for (const row of rows) {
          const lists = result.get(row.mediaItemId) ?? [];
          lists.push(row.list as SavedItemList);
          result.set(row.mediaItemId, lists);
        }
        return result;
      },
      { userId, count: mediaItemIds.length },
    );
  }

  private mapRow(row: typeof schema.userSavedItems.$inferSelect): UserSavedItem {
    return {
      id: row.id,
      userId: row.userId,
      mediaItemId: row.mediaItemId,
      list: row.list as SavedItemList,
      reasonKey: row.reasonKey ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
