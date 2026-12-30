import { Inject, Injectable, Logger } from '@nestjs/common';

import { aliasedTable, and, desc, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type {
  FixFieldType,
  FixReviewModeType,
} from '@/modules/fixes/domain/constants/fix.constants';
import { isPictureField, isTrailerField } from '@/modules/fixes/domain/policies/fix-field.registry';
import { toLoggedTrailerOf } from '@/modules/fixes/domain/policies/revision-trailer.policy';
import {
  readSourceTrailer,
  toYoutubeKey,
} from '@/modules/fixes/domain/policies/trailer-list.policy';
import type {
  IRevisionLogRepository,
  OverrideHistory,
  RevisionPage,
  RevisionPageQuery,
} from '@/modules/fixes/domain/repositories/revision-log.repository.interface';

import {
  listPicturesOf,
  toRevisionPicture,
  toRevisionRecord,
  type RevisionRow,
} from '../mappers/revision-record.mapper';
import { findPictureLanguages, type PictureLanguages } from '../stores/images.store';

const revision = schema.catalogRevisions;
const { mediaItems, users, catalogOverrides, catalogFixes } = schema;
const cursorRevision = aliasedTable(revision, 'cursor_revision');

const recordColumns = {
  revision,
  title: {
    id: mediaItems.id,
    type: mediaItems.type,
    slug: mediaItems.slug,
    title: mediaItems.title,
    posterPath: mediaItems.posterPath,
  },
  actor: {
    id: users.id,
    username: users.username,
    avatarUrl: users.avatarUrl,
    isProfilePublic: users.isProfilePublic,
  },
};

@Injectable()
export class DrizzleRevisionLogRepository implements IRevisionLogRepository {
  private readonly logger = new Logger(DrizzleRevisionLogRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async list({
    mediaItemId,
    onlyReverted,
    search,
    afterId,
    limit,
  }: RevisionPageQuery): Promise<RevisionPage> {
    const rows = await withDbError('list changes of our texts', this.logger, () =>
      this.db
        .select(recordColumns)
        .from(revision)
        .innerJoin(mediaItems, eq(mediaItems.id, revision.mediaItemId))
        .leftJoin(users, eq(users.id, revision.actorId))
        .where(
          and(
            isNull(mediaItems.deletedAt),
            mediaItemId === null ? undefined : eq(revision.mediaItemId, mediaItemId),
            onlyReverted ? isNotNull(revision.supersededBySeq) : undefined,
            search === null ? undefined : mentions(search),
            afterId === null ? undefined : this.isOlderThan(afterId),
          ),
        )
        .orderBy(desc(revision.createdAt), desc(revision.id))
        .limit(limit + 1),
    );
    const page = rows.slice(0, limit);
    const languages = await this.findLanguages(page);
    const revisions = page.map((row) => toRevisionRecord(row, languages));
    return { revisions, nextId: rows.length > limit ? (revisions.at(-1)?.id ?? null) : null };
  }

  async findHistory(revisionId: string): Promise<OverrideHistory | null> {
    const sameOverride = this.db
      .select({ overrideId: cursorRevision.overrideId })
      .from(cursorRevision)
      .where(eq(cursorRevision.id, revisionId));
    const rows = await withDbError(
      'read the history of a text',
      this.logger,
      () =>
        this.db
          .select({
            ...recordColumns,
            override: {
              state: catalogOverrides.state,
              headSeq: catalogOverrides.headSeq,
              sourceValue: catalogOverrides.sourceValue,
            },
            sourceVideos: mediaItems.sourceVideos,
            fix: {
              id: catalogFixes.id,
              reviewMode: catalogFixes.reviewMode,
              authorId: catalogFixes.authorId,
            },
          })
          .from(revision)
          .innerJoin(catalogOverrides, eq(catalogOverrides.id, revision.overrideId))
          .innerJoin(mediaItems, eq(mediaItems.id, revision.mediaItemId))
          .leftJoin(users, eq(users.id, revision.actorId))
          .leftJoin(catalogFixes, eq(catalogFixes.id, revision.fixId))
          .where(and(isNull(mediaItems.deletedAt), eq(revision.overrideId, sameOverride)))
          .orderBy(revision.seq),
      { revisionId },
    );
    const first = rows.at(0);
    if (!first) return null;
    const { sourceValue, ...override } = first.override;
    const mediaItemId = first.title.id;
    const field = first.revision.field as FixFieldType;
    const youtubeKey = toYoutubeKey(first.revision.itemKey);
    const languages = await this.findLanguages(rows);
    return {
      ...override,
      sourcePicture: isPictureField(field)
        ? toRevisionPicture(sourceValue, { mediaItemId, languages })
        : null,
      sourceTrailer: isTrailerField(field)
        ? toLoggedTrailerOf(readSourceTrailer(first.sourceVideos ?? [], youtubeKey))
        : null,
      changes: rows.map((row) => {
        const record = toRevisionRecord(row, languages);
        const { restoresBeforeSeq } = row.revision;
        const fix = row.fix && {
          reviewMode: row.fix.reviewMode as FixReviewModeType,
          authorId: row.fix.authorId,
        };
        return { record, seq: record.seq, origin: record.origin, restoresBeforeSeq, fix };
      }),
    };
  }

  private findLanguages(rows: readonly RevisionRow[]): Promise<PictureLanguages> {
    return withDbError('find languages of pictures', this.logger, () =>
      findPictureLanguages(this.db, rows.flatMap(listPicturesOf)),
    );
  }

  private isOlderThan(revisionId: string): SQL {
    const cursor = this.db
      .select({ createdAt: cursorRevision.createdAt, id: cursorRevision.id })
      .from(cursorRevision)
      .where(eq(cursorRevision.id, revisionId));
    return sql`(${revision.createdAt}, ${revision.id}) < ${cursor}`;
  }
}

function mentions(search: string): SQL | undefined {
  const text = search.toLowerCase();
  return or(
    sql`strpos(lower(${mediaItems.title}), ${text}) > 0`,
    sql`strpos(lower(${mediaItems.originalTitle}), ${text}) > 0`,
    sql`strpos(lower(${users.username}), ${text}) > 0`,
  );
}
