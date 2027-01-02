import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type ITitleStillsRepository,
  type StoredTitleStills,
} from '@/modules/catalog/domain/repositories/title-stills.repository.interface';
import { type StillsOwner } from '@/modules/catalog/domain/types/title-stills.types';
import { toVisibleStills } from '@/modules/catalog/domain/utils/title-stills.utils';
import {
  DOCUMENT_STORE,
  type IDocumentStore,
  readCheckedStills,
  TITLE_STILLS_SCHEMA_VERSION,
  toTitleStillsKey,
  withoutExcluded,
} from '@/modules/entity-docs/public';
import { type CheckedStill, type TitleStill } from '@/modules/shared/contracts';

const { mediaItems } = schema;

const STILLS_OWNER_FIELDS = {
  mediaItemId: mediaItems.id,
  tmdbId: mediaItems.tmdbId,
  type: mediaItems.type,
} as const;

const isReadyTitle = and(
  eq(mediaItems.ingestionStatus, IngestionStatus.READY),
  isNull(mediaItems.deletedAt),
);

@Injectable()
export class DrizzleTitleStillsRepository implements ITitleStillsRepository {
  private readonly logger = new Logger(DrizzleTitleStillsRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    @Inject(DOCUMENT_STORE)
    private readonly documents: IDocumentStore,
  ) {}

  async save(title: StillsOwner, stills: readonly CheckedStill[], checkedAt: Date): Promise<void> {
    await this.documents.put({
      key: toTitleStillsKey(title),
      schemaVersion: TITLE_STILLS_SCHEMA_VERSION[title.type],
      body: stills,
      fetchedAt: checkedAt,
    });
    await withDbError(
      'mark title stills checked',
      this.logger,
      () =>
        this.db
          .update(mediaItems)
          .set({ stillsCheckedAt: checkedAt })
          .where(eq(mediaItems.id, title.mediaItemId)),
      { mediaItemId: title.mediaItemId },
    );
  }

  async findChecked(title: StillsOwner): Promise<CheckedStill[] | null> {
    const document = await this.documents.get(toTitleStillsKey(title));
    return document && readCheckedStills(title.type, document);
  }

  async findVisible(title: StoredTitleStills): Promise<TitleStill[]> {
    if (title.stillsCheckedAt === null) return [];
    const stills = await this.findChecked(title);
    if (stills === null) {
      await this.askToCheckAgain(title.mediaItemId);
      return [];
    }
    return toVisibleStills(withoutExcluded(stills), title);
  }

  async findVisibleBySlug(type: MediaType, slug: string): Promise<TitleStill[] | null> {
    const titles = await withDbError(
      'find title for stills',
      this.logger,
      () =>
        this.db
          .select({
            ...STILLS_OWNER_FIELDS,
            hiddenStills: mediaItems.hiddenStills,
            backdropPath: mediaItems.backdropPath,
            mobileBackdropPath: mediaItems.mobileBackdropPath,
            stillsCheckedAt: mediaItems.stillsCheckedAt,
          })
          .from(mediaItems)
          .where(and(eq(mediaItems.type, type), eq(mediaItems.slug, slug), isReadyTitle))
          .limit(1),
      { type, slug },
    );
    const title = firstOrUndefined(titles);
    return title ? this.findVisible(title) : null;
  }

  findTitlesToCheck(checkedBefore: Date, limit: number): Promise<StillsOwner[]> {
    return withDbError(
      'find titles to check for stills',
      this.logger,
      () =>
        this.db
          .select(STILLS_OWNER_FIELDS)
          .from(mediaItems)
          .where(
            and(
              isReadyTitle,
              or(isNull(mediaItems.stillsCheckedAt), lt(mediaItems.stillsCheckedAt, checkedBefore)),
            ),
          )
          .orderBy(
            sql`${mediaItems.trendingRank} asc nulls last`,
            sql`${mediaItems.popularity} desc nulls last`,
            asc(mediaItems.id),
          )
          .limit(limit),
      { limit },
    );
  }

  private async askToCheckAgain(mediaItemId: string): Promise<void> {
    await withDbError(
      'ask to check title stills again',
      this.logger,
      () =>
        this.db
          .update(mediaItems)
          .set({ stillsCheckedAt: null })
          .where(and(eq(mediaItems.id, mediaItemId), isNotNull(mediaItems.stillsCheckedAt))),
      { mediaItemId },
    );
    this.logger.log({
      message: 'catalog.title_stills.document_missing',
      mediaItemId,
      reason: 'the stored document is gone or unreadable, the next backfill fetches it again',
    });
  }
}
