import { sql } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { type EpisodePlace, type RenumberedEpisode } from '@/modules/shared/contracts';

import { type DrizzleTransaction } from '../utils/drizzle-transaction';

import { isPrunableEpisode } from './shared/prunable-episode';

interface ParkedEpisode extends Record<string, unknown> {
  id: string;
  position: number;
  toSeason: number;
  toNumber: number;
}

interface RenumberedCounts {
  moved: number;
  merged: number;
}

function toRows(showId: string, parked: readonly ParkedEpisode[]) {
  return sql`(
    SELECT parked.id, parked.position, target.id AS season_id, parked."toNumber" AS number
    FROM jsonb_to_recordset(${JSON.stringify(parked)}::text::jsonb)
      AS parked(id uuid, position int, "toSeason" int, "toNumber" int)
    JOIN ${schema.seasons} target
      ON target.show_id = ${showId} AND target.number = parked."toSeason"
  )`;
}

function toMoves(renumbered: readonly RenumberedEpisode[]) {
  const moves = renumbered.map(({ from, to, airDate }, position) => ({
    position,
    from_season: from.seasonNumber,
    from_number: from.number,
    to_season: to.seasonNumber,
    to_number: to.number,
    air_date: airDate.toISOString(),
  }));
  return sql`jsonb_to_recordset(${JSON.stringify(moves)}::text::jsonb)
    AS move(position int, from_season int, from_number int, to_season int, to_number int,
      air_date timestamp)`;
}

function placedAmong(places: readonly EpisodePlace[]) {
  return sql`(s.number, ${schema.episodes.number}) IN (
    SELECT place."seasonNumber", place.number
    FROM jsonb_to_recordset(${JSON.stringify(places)}::text::jsonb)
      AS place("seasonNumber" int, number int)
  )`;
}

async function renumberNotifiedMarkers(
  tx: DrizzleTransaction,
  showId: string,
  renumbered: readonly RenumberedEpisode[],
  outlivingSync: readonly EpisodePlace[],
): Promise<void> {
  const subscriptionOfMovedEpisode = sql`
    subscription.media_item_id = show.media_item_id
      AND show.id = ${showId}
      AND s.show_id = show.id
      AND s.number = move.from_season
      AND e.season_id = s.id
      AND e.number = move.from_number
      AND e.air_date = move.air_date
  `;
  const moved = sql`
    ${toMoves(renumbered)}, ${schema.shows} show, ${schema.seasons} s, ${schema.episodes} e
  `;
  await tx.execute(sql`
    UPDATE ${schema.userSubscriptions} AS subscription
    SET last_notified_episode_key = 'S' || move.to_season || 'E' || move.to_number
    FROM ${moved}
    WHERE ${subscriptionOfMovedEpisode}
      AND subscription.last_notified_episode_key = 'S' || move.from_season || 'E' || move.from_number
  `);
  await tx.execute(sql`
    UPDATE ${schema.userSubscriptions} AS subscription
    SET last_notified_season_number = move.to_season
    FROM ${moved}
    WHERE ${subscriptionOfMovedEpisode}
      AND subscription.last_notified_season_number = move.from_season
      AND move.to_season <> move.from_season
      AND e.air_date <= now() AT TIME ZONE 'UTC'
      AND NOT EXISTS (
        SELECT 1 FROM ${schema.episodes}
        WHERE ${schema.episodes.seasonId} = s.id
          AND ${schema.episodes.airDate} <= now() AT TIME ZONE 'UTC'
          AND (NOT (${isPrunableEpisode(tx)}) OR ${placedAmong(outlivingSync)})
          AND (
            ${schema.episodes.number} > e.number
            OR (move.to_season < move.from_season AND NOT ${placedAmong(renumbered.map(({ from }) => from))})
          )
      )
  `);
}

async function parkEpisodes(
  tx: DrizzleTransaction,
  showId: string,
  renumbered: readonly RenumberedEpisode[],
): Promise<ParkedEpisode[]> {
  return tx.execute<ParkedEpisode>(sql`
    UPDATE ${schema.episodes} AS e
    SET number = -1 - e.number
    FROM ${toMoves(renumbered)}, ${schema.seasons} s
    WHERE s.show_id = ${showId}
      AND s.number = move.from_season
      AND e.season_id = s.id
      AND e.number = move.from_number
      AND e.air_date = move.air_date
    RETURNING e.id, move.position, move.to_season AS "toSeason", move.to_number AS "toNumber"
  `);
}

async function moveToFreePlaces(
  tx: DrizzleTransaction,
  showId: string,
  parked: readonly ParkedEpisode[],
): Promise<Set<string>> {
  const moved = await tx.execute<{ id: string }>(sql`
    UPDATE ${schema.episodes} AS e
    SET season_id = arrival.season_id, number = arrival.number
    FROM (
      SELECT DISTINCT ON (place.season_id, place.number) place.id, place.season_id, place.number
      FROM ${toRows(showId, parked)} AS place
      WHERE NOT EXISTS (
        SELECT 1 FROM ${schema.episodes} occupant
        WHERE occupant.season_id = place.season_id AND occupant.number = place.number
      )
      ORDER BY place.season_id, place.number, place.position
    ) AS arrival
    WHERE e.id = arrival.id
    RETURNING e.id
  `);
  return new Set(moved.map(({ id }) => id));
}

async function mergeIntoOccupants(
  tx: DrizzleTransaction,
  showId: string,
  parked: readonly ParkedEpisode[],
): Promise<void> {
  if (parked.length === 0) return;
  const twins = sql`
    ${toRows(showId, parked)} AS place
    JOIN ${schema.episodes} occupant
      ON occupant.season_id = place.season_id AND occupant.number = place.number
  `;
  await tx.execute(sql`
    INSERT INTO ${schema.userEpisodeProgress} AS stored (user_id, episode_id, watched_at, date_known)
    SELECT DISTINCT ON (mark.user_id, occupant.id)
      mark.user_id, occupant.id, mark.watched_at, mark.date_known
    FROM ${twins}
    JOIN ${schema.userEpisodeProgress} mark ON mark.episode_id = place.id
    ORDER BY mark.user_id, occupant.id, mark.date_known DESC, mark.watched_at
    ON CONFLICT (user_id, episode_id)
      DO UPDATE SET watched_at = excluded.watched_at, date_known = excluded.date_known
      WHERE (NOT excluded.date_known, excluded.watched_at) < (NOT stored.date_known, stored.watched_at)
  `);
  await tx.execute(sql`
    INSERT INTO ${schema.userViewingEpisodes} AS listed (viewing_id, episode_id, watched_at)
    SELECT repeated.viewing_id, occupant.id, min(repeated.watched_at)
    FROM ${twins}
    JOIN ${schema.userViewingEpisodes} repeated ON repeated.episode_id = place.id
    GROUP BY repeated.viewing_id, occupant.id
    ON CONFLICT (viewing_id, episode_id)
      DO UPDATE SET watched_at = COALESCE(listed.watched_at, excluded.watched_at)
  `);
  await tx.execute(sql`
    DELETE FROM ${schema.episodes} e
    USING ${twins}
    WHERE e.id = place.id
  `);
}

export async function renumberStoredEpisodes(
  tx: DrizzleTransaction,
  showId: string,
  renumbered: readonly RenumberedEpisode[],
  outlivingSync: readonly EpisodePlace[],
): Promise<RenumberedCounts> {
  await renumberNotifiedMarkers(tx, showId, renumbered, outlivingSync);
  const parked = await parkEpisodes(tx, showId, renumbered);
  if (parked.length === 0) return { moved: 0, merged: 0 };
  const moved = await moveToFreePlaces(tx, showId, [...parked]);
  const twins = parked.filter(({ id }) => !moved.has(id));
  await mergeIntoOccupants(tx, showId, twins);
  return { moved: moved.size, merged: twins.length };
}
