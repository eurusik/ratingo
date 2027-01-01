import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, isNotNull, isNull, lt, notExists, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { ImageOrigin } from '@/modules/fixes/domain/constants/image.constants';
import type {
  ImageUpload,
  NewImageUpload,
  UnusedImage,
} from '@/modules/fixes/domain/entities/uploaded-image.entity';
import type { IImageUploadRepository } from '@/modules/fixes/domain/repositories/image-upload.repository.interface';

import { lockTitle } from '../stores/transaction';

@Injectable()
export class DrizzleImageUploadRepository implements IImageUploadRepository {
  private readonly logger = new Logger(DrizzleImageUploadRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async registerUpload({ actorId, now, ...upload }: NewImageUpload): Promise<ImageUpload> {
    const { mediaItemId, kind, contentHash, removingAt } = schema.catalogImages;
    const rows = await withDbError(
      'register an uploaded image',
      this.logger,
      () =>
        this.db
          .insert(schema.catalogImages)
          .values({
            ...upload,
            origin: ImageOrigin.UPLOAD,
            addedBy: actorId,
            touchedAt: now,
            createdAt: now,
          })
          .onConflictDoUpdate({
            target: [mediaItemId, kind, contentHash],
            targetWhere: sql`${contentHash} IS NOT NULL AND ${removingAt} IS NULL`,
            set: { touchedAt: now },
          })
          .returning(),
      { mediaItemId: upload.mediaItemId, kind: upload.kind },
    );
    const { id, path, width, height } = rows[0];
    return { id, path, width, height };
  }

  async markReady(id: string, now: Date): Promise<boolean> {
    const rows = await withDbError(
      'mark an uploaded image ready',
      this.logger,
      () =>
        this.db
          .update(schema.catalogImages)
          .set({ readyAt: now })
          .where(and(eq(schema.catalogImages.id, id), isNull(schema.catalogImages.removingAt)))
          .returning({ id: schema.catalogImages.id }),
      { id },
    );
    return rows.length > 0;
  }

  findUnused({
    touchedBefore,
    limit,
  }: {
    touchedBefore: Date;
    limit: number;
  }): Promise<UnusedImage[]> {
    const { id, path, mediaItemId, touchedAt } = schema.catalogImages;
    return withDbError('find unused images', this.logger, () =>
      this.db
        .select({
          id,
          path,
          mediaItemId,
          type: schema.mediaItems.type,
          tmdbId: schema.mediaItems.tmdbId,
        })
        .from(schema.catalogImages)
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, mediaItemId))
        .where(isUnused(touchedBefore))
        .orderBy(asc(touchedAt), asc(id))
        .limit(limit),
    );
  }

  claimUnused(
    image: UnusedImage,
    { touchedBefore, now }: { touchedBefore: Date; now: Date },
  ): Promise<boolean> {
    return withDbError(
      'claim an unused image',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await lockTitle(tx, image);
          const rows = await tx
            .update(schema.catalogImages)
            .set({ removingAt: now, readyAt: null })
            .where(
              and(
                eq(schema.catalogImages.id, image.id),
                isUnused(touchedBefore),
                ...this.isMentionedNowhere(image),
              ),
            )
            .returning({ id: schema.catalogImages.id });
          return rows.length > 0;
        }),
      { id: image.id },
    );
  }

  async deleteClaimed(id: string): Promise<void> {
    await withDbError(
      'delete an unused image',
      this.logger,
      () =>
        this.db
          .delete(schema.catalogImages)
          .where(and(eq(schema.catalogImages.id, id), isNotNull(schema.catalogImages.removingAt))),
      { id },
    );
  }

  private isMentionedNowhere({ mediaItemId, path }: UnusedImage) {
    const { mediaItems, catalogOverrides, catalogRevisions } = schema;
    return [
      notExists(
        this.db
          .select({ id: mediaItems.id })
          .from(mediaItems)
          .where(
            and(
              eq(mediaItems.id, mediaItemId),
              or(
                eq(mediaItems.posterPath, path),
                eq(mediaItems.backdropPath, path),
                eq(mediaItems.mobileBackdropPath, path),
              ),
            ),
          ),
      ),
      notExists(
        this.db
          .select({ id: catalogOverrides.id })
          .from(catalogOverrides)
          .where(
            and(eq(catalogOverrides.mediaItemId, mediaItemId), eq(catalogOverrides.value, path)),
          ),
      ),
      notExists(
        this.db
          .select({ id: catalogRevisions.id })
          .from(catalogRevisions)
          .where(
            and(
              eq(catalogRevisions.mediaItemId, mediaItemId),
              or(eq(catalogRevisions.valueBefore, path), eq(catalogRevisions.valueAfter, path)),
            ),
          ),
      ),
    ];
  }
}

function isUnused(touchedBefore: Date) {
  const { origin, publishedAt, touchedAt, removingAt } = schema.catalogImages;
  return and(
    eq(origin, ImageOrigin.UPLOAD),
    isNull(publishedAt),
    or(lt(touchedAt, touchedBefore), isNotNull(removingAt)),
  );
}
