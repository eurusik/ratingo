import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  ImageKind,
  ImageOrigin,
  MAX_IMAGES,
  type ImageKindType,
} from '@/modules/fixes/domain/constants/image.constants';
import type {
  IllustratedTitle,
  TitleImage,
} from '@/modules/fixes/domain/entities/title-image.entity';
import type { IImageRepository } from '@/modules/fixes/domain/repositories/image.repository.interface';

import { isImageUsable } from '../stores/images.store';

@Injectable()
export class DrizzleImageRepository implements IImageRepository {
  private readonly logger = new Logger(DrizzleImageRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findTitle(mediaItemId: string): Promise<IllustratedTitle | null> {
    const { type, tmdbId, originalLanguage, posterPath, backdropPath, mobileBackdropPath } =
      schema.mediaItems;
    const rows = await withDbError(
      'find a title to choose images for',
      this.logger,
      () =>
        this.db
          .select({
            type,
            tmdbId,
            originalLanguage,
            posterPath,
            backdropPath,
            mobileBackdrop: mobileBackdropPath,
          })
          .from(schema.mediaItems)
          .where(and(eq(schema.mediaItems.id, mediaItemId), isNull(schema.mediaItems.deletedAt))),
      { mediaItemId },
    );
    const row = rows.at(0);
    if (!row) return null;
    const { posterPath: poster, backdropPath: backdrop, ...title } = row;
    return { ...title, shown: { [ImageKind.POSTER]: poster, [ImageKind.BACKDROP]: backdrop } };
  }

  async findImage({
    mediaItemId,
    kind,
    path,
  }: {
    mediaItemId: string;
    kind: ImageKindType;
    path: string;
  }): Promise<TitleImage | null> {
    const { language, width, height } = schema.catalogImages;
    const rows = await withDbError(
      'find an image chosen before',
      this.logger,
      () =>
        this.db
          .select({ path: schema.catalogImages.path, language, width, height })
          .from(schema.catalogImages)
          .where(
            and(
              eq(schema.catalogImages.mediaItemId, mediaItemId),
              eq(schema.catalogImages.kind, kind),
              eq(schema.catalogImages.path, path),
              isImageUsable,
            ),
          ),
      { mediaItemId, kind },
    );
    return rows.at(0) ?? null;
  }

  listUploads(mediaItemId: string, kind: ImageKindType): Promise<TitleImage[]> {
    const { id, path, language, width, height, createdAt } = schema.catalogImages;
    return withDbError(
      'list uploaded images of a title',
      this.logger,
      () =>
        this.db
          .select({ path, language, width, height })
          .from(schema.catalogImages)
          .where(
            and(
              eq(schema.catalogImages.mediaItemId, mediaItemId),
              eq(schema.catalogImages.kind, kind),
              eq(schema.catalogImages.origin, ImageOrigin.UPLOAD),
              isImageUsable,
            ),
          )
          .orderBy(desc(createdAt), desc(id))
          .limit(MAX_IMAGES),
      { mediaItemId, kind },
    );
  }
}
