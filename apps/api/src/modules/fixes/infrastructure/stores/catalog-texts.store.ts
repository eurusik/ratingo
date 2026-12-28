import { and, eq, sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import {
  indexCatalogTexts,
  type CatalogText,
  type CatalogTexts,
} from '@/modules/fixes/domain/entities/catalog-text.entity';
import type { SourceEpisode } from '@/modules/fixes/domain/entities/episode-anchor.entity';
import { toAirDay } from '@/modules/fixes/domain/utils/air-day';

import type { FixesTransaction } from './transaction';

const EPISODE_TEXTS_CHUNK_SIZE = 500;

export interface StoredTexts {
  texts: CatalogTexts;
  episodes: SourceEpisode[];
}

export async function readCatalogTexts(
  tx: FixesTransaction,
  mediaItemId: string,
  { withEpisodes }: { withEpisodes: boolean },
): Promise<StoredTexts> {
  const media = await tx
    .select({ title: schema.mediaItems.title, overview: schema.mediaItems.overview })
    .from(schema.mediaItems)
    .where(eq(schema.mediaItems.id, mediaItemId));
  const mediaTexts = media.flatMap(({ title, overview }) => [
    { field: FixField.MEDIA_TITLE, address: null, text: title },
    { field: FixField.MEDIA_OVERVIEW, address: null, text: overview },
  ]);
  const rows = withEpisodes ? await readEpisodes(tx, mediaItemId) : [];
  const episodeTexts = rows.flatMap(({ title, overview, seasonNumber, episodeNumber }) => {
    const address = { seasonNumber, episodeNumber };
    return [
      { field: FixField.EPISODE_TITLE, address, text: title },
      { field: FixField.EPISODE_OVERVIEW, address, text: overview },
    ];
  });
  return {
    texts: indexCatalogTexts([...mediaTexts, ...episodeTexts]),
    episodes: rows.map(({ seasonNumber, episodeNumber, originalTitle, airDate }) => ({
      seasonNumber,
      episodeNumber,
      originalTitle,
      airDay: toAirDay(airDate),
    })),
  };
}

function readEpisodes(tx: FixesTransaction, mediaItemId: string) {
  return tx
    .select({
      seasonNumber: schema.seasons.number,
      episodeNumber: schema.episodes.number,
      title: schema.episodes.title,
      overview: schema.episodes.overview,
      originalTitle: schema.episodes.originalTitle,
      airDate: schema.episodes.airDate,
    })
    .from(schema.episodes)
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
    .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
    .where(eq(schema.shows.mediaItemId, mediaItemId))
    .orderBy(schema.seasons.number, schema.episodes.number);
}

export async function writeCatalogTexts(
  tx: FixesTransaction,
  mediaItemId: string,
  written: readonly CatalogText[],
): Promise<void> {
  await writeMediaTexts(tx, mediaItemId, written);
  await writeEpisodeTexts(tx, mediaItemId, written, FixField.EPISODE_TITLE);
  await writeEpisodeTexts(tx, mediaItemId, written, FixField.EPISODE_OVERVIEW);
}

async function writeMediaTexts(
  tx: FixesTransaction,
  mediaItemId: string,
  written: readonly CatalogText[],
): Promise<void> {
  const title = written.find(({ field }) => field === FixField.MEDIA_TITLE);
  const overview = written.find(({ field }) => field === FixField.MEDIA_OVERVIEW);
  if (!title && !overview) return;
  await tx
    .update(schema.mediaItems)
    .set({
      ...(title?.text && { title: title.text }),
      ...(overview && { overview: overview.text }),
      updatedAt: sql`now()`,
    })
    .where(eq(schema.mediaItems.id, mediaItemId));
}

async function writeEpisodeTexts(
  tx: FixesTransaction,
  mediaItemId: string,
  written: readonly CatalogText[],
  field: typeof FixField.EPISODE_TITLE | typeof FixField.EPISODE_OVERVIEW,
): Promise<void> {
  const rows = written.filter((text) => text.field === field).map(toValuesRow);
  const column =
    field === FixField.EPISODE_TITLE ? schema.episodes.title : schema.episodes.overview;
  for (let start = 0; start < rows.length; start += EPISODE_TEXTS_CHUNK_SIZE) {
    const chunk = rows.slice(start, start + EPISODE_TEXTS_CHUNK_SIZE);
    await tx.execute(sql`
      UPDATE ${schema.episodes}
      SET ${sql.identifier(column.name)} = v.text
      FROM (VALUES ${sql.join(chunk, sql`, `)}) AS v(season_number, episode_number, text),
        ${schema.seasons}, ${schema.shows}
      WHERE ${and(
        eq(schema.shows.mediaItemId, mediaItemId),
        eq(schema.seasons.showId, schema.shows.id),
        eq(schema.episodes.seasonId, schema.seasons.id),
        sql`${schema.seasons.number} = v.season_number`,
        sql`${schema.episodes.number} = v.episode_number`,
      )}
    `);
  }
}

function toValuesRow({ address, text }: CatalogText): SQL {
  return sql`(${address?.seasonNumber ?? null}::integer, ${address?.episodeNumber ?? null}::integer, ${text}::text)`;
}
