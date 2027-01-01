import { and, eq, sql, type SQL } from 'drizzle-orm';
import { type AnyPgColumn } from 'drizzle-orm/pg-core';

import * as schema from '@/database/schema';
import { FixField, type MovieFactFixField } from '@/modules/fixes/domain/constants/fix.constants';
import {
  indexCatalogTexts,
  type CatalogText,
  type CatalogTexts,
} from '@/modules/fixes/domain/entities/catalog-text.entity';
import type { SourceEpisode } from '@/modules/fixes/domain/entities/episode-anchor.entity';
import type { MediaFixField } from '@/modules/fixes/domain/entities/stored-override.entity';
import { isYearOnly } from '@/modules/fixes/domain/policies/fact-value.policy';
import { toAirDay } from '@/modules/fixes/domain/utils/air-day';

import type { FixesTransaction } from './transaction';

const EPISODE_TEXTS_CHUNK_SIZE = 500;

const {
  title,
  originalTitle,
  englishTitle,
  overview,
  posterPath,
  backdropPath,
  mobileBackdropPath,
  tagline,
  ageRating,
  releaseDate,
  releaseDateYearOnly,
} = schema.mediaItems;
const { theatricalReleaseDate, digitalReleaseDate, runtime } = schema.movies;

const MEDIA_COLUMNS = {
  [FixField.MEDIA_TITLE]: title,
  [FixField.MEDIA_ORIGINAL_TITLE]: originalTitle,
  [FixField.MEDIA_ENGLISH_TITLE]: englishTitle,
  [FixField.MEDIA_OVERVIEW]: overview,
  [FixField.MEDIA_POSTER]: posterPath,
  [FixField.MEDIA_BACKDROP]: backdropPath,
  [FixField.MEDIA_MOBILE_BACKDROP]: mobileBackdropPath,
  [FixField.MEDIA_TAGLINE]: tagline,
  [FixField.MEDIA_AGE_RATING]: ageRating,
  [FixField.MEDIA_RELEASE_DATE]: sql<
    string | null
  >`to_char(${releaseDate}, CASE WHEN ${releaseDateYearOnly} THEN 'YYYY' ELSE 'YYYY-MM-DD' END)`,
} as const satisfies Record<Exclude<MediaFixField, MovieFactFixField>, unknown>;
const MOVIE_COLUMNS = {
  [FixField.MEDIA_THEATRICAL_RELEASE_DATE]: toDay(theatricalReleaseDate),
  [FixField.MEDIA_DIGITAL_RELEASE_DATE]: toDay(digitalReleaseDate),
  [FixField.MEDIA_RUNTIME]: sql<string | null>`nullif(${runtime}, 0)::text`,
} as const satisfies Record<MovieFactFixField, unknown>;
const MEDIA_FIELDS = Object.keys(MEDIA_COLUMNS) as (keyof typeof MEDIA_COLUMNS)[];
const MOVIE_FIELDS = Object.keys(MOVIE_COLUMNS) as MovieFactFixField[];

type WrittenTexts = ReadonlyMap<CatalogText['field'], string | null>;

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
    .select({ ...MEDIA_COLUMNS, ...MOVIE_COLUMNS, movieId: schema.movies.id })
    .from(schema.mediaItems)
    .leftJoin(schema.movies, eq(schema.movies.mediaItemId, schema.mediaItems.id))
    .where(eq(schema.mediaItems.id, mediaItemId));
  const mediaTexts = media.flatMap((row) =>
    [...MEDIA_FIELDS, ...(row.movieId === null ? [] : MOVIE_FIELDS)].map((field) => ({
      field,
      address: null,
      text: row[field],
    })),
  );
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
  const texts: WrittenTexts = new Map(written.map(({ field, text }) => [field, text]));
  const hasMovieFacts = MOVIE_FIELDS.some((field) => texts.has(field));
  if (!hasMovieFacts && !MEDIA_FIELDS.some((field) => texts.has(field))) return;
  const premiere = texts.get(FixField.MEDIA_RELEASE_DATE);
  await tx
    .update(schema.mediaItems)
    .set({
      title: texts.get(FixField.MEDIA_TITLE) ?? undefined,
      originalTitle: texts.get(FixField.MEDIA_ORIGINAL_TITLE),
      englishTitle: texts.get(FixField.MEDIA_ENGLISH_TITLE),
      overview: texts.get(FixField.MEDIA_OVERVIEW),
      posterPath: texts.get(FixField.MEDIA_POSTER),
      backdropPath: texts.get(FixField.MEDIA_BACKDROP),
      mobileBackdropPath: texts.get(FixField.MEDIA_MOBILE_BACKDROP),
      tagline: texts.get(FixField.MEDIA_TAGLINE),
      ageRating: texts.get(FixField.MEDIA_AGE_RATING),
      releaseDate: parseText(premiere, toFirstDay),
      releaseDateYearOnly: premiere === undefined ? undefined : isYearOnly(premiere ?? ''),
      updatedAt: sql`now()`,
    })
    .where(eq(schema.mediaItems.id, mediaItemId));
  if (hasMovieFacts) await writeMovieFacts(tx, mediaItemId, texts);
}

async function writeMovieFacts(
  tx: FixesTransaction,
  mediaItemId: string,
  texts: WrittenTexts,
): Promise<void> {
  await tx
    .update(schema.movies)
    .set({
      theatricalReleaseDate: parseText(
        texts.get(FixField.MEDIA_THEATRICAL_RELEASE_DATE),
        toFirstDay,
      ),
      digitalReleaseDate: parseText(texts.get(FixField.MEDIA_DIGITAL_RELEASE_DATE), toFirstDay),
      runtime: parseText(texts.get(FixField.MEDIA_RUNTIME), Number),
    })
    .where(eq(schema.movies.mediaItemId, mediaItemId));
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

function toDay(column: AnyPgColumn) {
  return sql<string | null>`to_char(${column}, 'YYYY-MM-DD')`;
}

function toFirstDay(text: string): Date {
  return new Date(isYearOnly(text) ? `${text}-01-01T00:00:00Z` : `${text}T00:00:00Z`);
}

function parseText<Value>(
  text: string | null | undefined,
  parse: (text: string) => Value,
): Value | null | undefined {
  return text === null || text === undefined ? text : parse(text);
}
