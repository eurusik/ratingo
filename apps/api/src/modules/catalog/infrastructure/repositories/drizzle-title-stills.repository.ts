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
import {
  readStillsDocument,
  TITLE_STILLS_SCHEMA_VERSION,
  withoutHiddenStills,
} from '@/modules/catalog/domain/utils/title-stills.utils';
import {
  DOCUMENT_STORE,
  ENTITY_DOC_KIND,
  type EntityDocKey,
  type IDocumentStore,
} from '@/modules/entity-docs/public';
import { type TitleStill } from '@/modules/shared/contracts';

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

function toDocumentKey({ type, tmdbId }: Pick<StillsOwner, 'type' | 'tmdbId'>): EntityDocKey {
  const kind =
    type === MediaType.MOVIE ? ENTITY_DOC_KIND.MOVIE_STILLS : ENTITY_DOC_KIND.SHOW_STILLS;
  return { kind, tmdbId };
}

@Injectable()
export class DrizzleTitleStillsRepository implements ITitleStillsRepository {
  private readonly logger = new Logger(DrizzleTitleStillsRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    @Inject(DOCUMENT_STORE)
    private readonly documents: IDocumentStore,
  ) {}

  async save(title: StillsOwner, stills: readonly TitleStill[], checkedAt: Date): Promise<void> {
    await this.documents.put({
      key: toDocumentKey(title),
      schemaVersion: TITLE_STILLS_SCHEMA_VERSION,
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

  async findVisible(title: StoredTitleStills): Promise<TitleStill[]> {
    if (title.stillsCheckedAt === null) return [];
    const document = await this.documents.get(toDocumentKey(title));
    const stills = document && readStillsDocument(document.schemaVersion, document.body);
    if (stills === null) {
      await this.askToCheckAgain(title.mediaItemId);
      return [];
    }
    return withoutHiddenStills(stills, title.hiddenStills);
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
