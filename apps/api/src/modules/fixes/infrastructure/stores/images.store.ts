import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import * as schema from '@/database/schema';
import type {
  ChosenImage,
  ImageLanguageChange,
} from '@/modules/fixes/domain/entities/title-image.entity';
import { FixValueProblem, InvalidFixValueError } from '@/modules/fixes/domain/errors/fix.errors';
import { toPictureField } from '@/modules/fixes/domain/policies/fix-field.registry';

import type { FixesTransaction } from './transaction';

export interface PictureReference {
  mediaItemId: string;
  path: string;
}

export type PictureLanguages = ReadonlyMap<string, string | null>;

interface Publication {
  mediaItemId: string;
  actorId: string;
  now: Date;
}

export const isImageUsable = and(
  isNotNull(schema.catalogImages.readyAt),
  isNull(schema.catalogImages.removingAt),
);

export async function rememberChosenImages(
  tx: FixesTransaction,
  images: readonly ChosenImage[],
  { mediaItemId, actorId, now }: Publication,
): Promise<void> {
  if (images.length === 0) return;
  await tx
    .insert(schema.catalogImages)
    .values(
      images.map((image) => ({
        ...image,
        mediaItemId,
        addedBy: actorId,
        readyAt: now,
        publishedAt: now,
        touchedAt: now,
      })),
    )
    .onConflictDoNothing();
}

export async function publishUploads(
  tx: FixesTransaction,
  images: readonly ChosenImage[],
  { mediaItemId, now }: Publication,
): Promise<ImageLanguageChange[]> {
  const changes: ImageLanguageChange[] = [];
  for (const { kind, path, language } of images) {
    const isUpload = and(
      eq(schema.catalogImages.mediaItemId, mediaItemId),
      eq(schema.catalogImages.kind, kind),
      eq(schema.catalogImages.path, path),
      isImageUsable,
    );
    const stored = await tx
      .select({ language: schema.catalogImages.language })
      .from(schema.catalogImages)
      .where(isUpload)
      .for('update');
    if (stored.length === 0) {
      throw new InvalidFixValueError(toPictureField(kind), FixValueProblem.IMAGE_NOT_READY);
    }
    await tx
      .update(schema.catalogImages)
      .set({
        language,
        publishedAt: sql`coalesce(${schema.catalogImages.publishedAt}, ${now.toISOString()}::timestamptz)`,
      })
      .where(isUpload);
    const before = stored[0].language;
    if (before !== language) changes.push({ path, before, after: language });
  }
  return changes;
}

export async function findPictureLanguages(
  db: PostgresJsDatabase<typeof schema>,
  pictures: readonly PictureReference[],
): Promise<PictureLanguages> {
  if (pictures.length === 0) return new Map();
  const { mediaItemId, path, language } = schema.catalogImages;
  const rows = await db
    .select({ mediaItemId, path, language })
    .from(schema.catalogImages)
    .where(
      and(
        inArray(mediaItemId, [...new Set(pictures.map((picture) => picture.mediaItemId))]),
        inArray(path, [...new Set(pictures.map((picture) => picture.path))]),
      ),
    );
  return new Map(rows.map((row) => [toPictureKey(row), row.language]));
}

export function toPictureKey({ mediaItemId, path }: PictureReference): string {
  return `${mediaItemId}:${path}`;
}
