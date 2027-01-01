import { and, eq, notInArray, sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import {
  FIX_OPERATION,
  FixEntityKind,
  FixField,
  type ListItemFixField,
} from '@/modules/fixes/domain/constants/fix.constants';
import {
  OverrideState,
  type DetachReasonType,
} from '@/modules/fixes/domain/constants/override.constants';
import type { EpisodeAddress } from '@/modules/fixes/domain/entities/episode-address.entity';
import type {
  EpisodeTextOverride,
  ListItemOverride,
  MediaTextOverride,
  StillOverride,
  StoredOverride,
  TrailerOverride,
} from '@/modules/fixes/domain/entities/stored-override.entity';
import { FIX_FIELDS } from '@/modules/fixes/domain/policies/fix-field.registry';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';

import type { FixesTransaction } from './transaction';

const SAVE_CHUNK_SIZE = 500;
const LIST_ITEM_FIELDS: ListItemFixField[] = [FixField.MEDIA_VIDEOS, FixField.MEDIA_STILLS];

type OverrideRow = typeof schema.catalogOverrides.$inferSelect;

export const isPlacedOrDetached = sql`${schema.catalogOverrides.state} IN ('active', 'released', 'detached')`;

export async function loadOverrides(
  tx: FixesTransaction,
  mediaItemId: string,
): Promise<StoredOverride[]> {
  const rows = await readRows(
    tx,
    mediaItemId,
    notInArray(schema.catalogOverrides.field, LIST_ITEM_FIELDS),
  );
  return rows.flatMap((row) => toStoredOverride(mediaItemId, row) ?? []);
}

export function loadTrailerOverrides(
  tx: FixesTransaction,
  mediaItemId: string,
): Promise<TrailerOverride[]> {
  return loadListItems(tx, mediaItemId, FixField.MEDIA_VIDEOS);
}

export function loadStillOverrides(
  tx: FixesTransaction,
  mediaItemId: string,
): Promise<StillOverride[]> {
  return loadListItems(tx, mediaItemId, FixField.MEDIA_STILLS);
}

async function loadListItems<Field extends ListItemFixField>(
  tx: FixesTransaction,
  mediaItemId: string,
  field: Field,
): Promise<ListItemOverride<Field>[]> {
  const rows = await readRows(tx, mediaItemId, eq(schema.catalogOverrides.field, field));
  return rows.map((row) => ({
    ...toContent(mediaItemId, row),
    entityKind: FixEntityKind.MEDIA,
    field,
    itemKey: row.itemKey,
    address: null,
    anchor: null,
  }));
}

function readRows(tx: FixesTransaction, mediaItemId: string, ofField: SQL): Promise<OverrideRow[]> {
  return tx
    .select()
    .from(schema.catalogOverrides)
    .where(
      and(
        eq(schema.catalogOverrides.mediaItemId, mediaItemId),
        eq(schema.catalogOverrides.op, FIX_OPERATION),
        isPlacedOrDetached,
        ofField,
      ),
    )
    .orderBy(schema.catalogOverrides.createdAt, schema.catalogOverrides.id);
}

function toContent(mediaItemId: string, row: OverrideRow) {
  return {
    id: row.id,
    mediaItemId,
    state: row.state,
    value: row.value,
    sourceValue: row.sourceValue,
    sourceChangedAt: row.sourceChangedAt,
    detachedAt: row.detachedAt,
    detachedReason: row.detachedReason as DetachReasonType | null,
    headSeq: row.headSeq,
  };
}

function toStoredOverride(mediaItemId: string, row: OverrideRow): StoredOverride | null {
  const content = toContent(mediaItemId, row);
  if (row.entityKind === FixEntityKind.MEDIA) {
    const field = row.field as MediaTextOverride['field'];
    return { ...content, entityKind: FixEntityKind.MEDIA, field, address: null, anchor: null };
  }
  const { seasonNumber, episodeNumber, anchor } = row;
  if (seasonNumber === null || episodeNumber === null || anchor === null) return null;
  return {
    ...content,
    entityKind: FixEntityKind.EPISODE,
    field: row.field as EpisodeTextOverride['field'],
    address: { seasonNumber, episodeNumber },
    anchor,
  };
}

export async function insertOverride(
  tx: FixesTransaction,
  override: StoredOverride,
  now: Date,
): Promise<void> {
  const { address, ...content } = override;
  await tx.insert(schema.catalogOverrides).values({
    ...content,
    ...toAddressColumns(address),
    targetKey: toTargetKey(override.mediaItemId, address),
    op: FIX_OPERATION,
    onSourceChange: FIX_FIELDS[override.field].onSourceChange,
    sourceSeenAt: now,
  });
}

export async function saveOverrides(
  tx: FixesTransaction,
  overrides: readonly StoredOverride[],
  now: Date,
): Promise<void> {
  for (let start = 0; start < overrides.length; start += SAVE_CHUNK_SIZE) {
    const places = overrides
      .slice(start, start + SAVE_CHUNK_SIZE)
      .map(({ id, state, mediaItemId, address }) => {
        const targetKey = toTargetKey(mediaItemId, address);
        return sql`(${id}::uuid, ${targetKey}::text, ${state}::text)`;
      });
    await tx.execute(sql`
      UPDATE ${schema.catalogOverrides} AS o
      SET target_key = 'moving:' || o.id::text
      FROM (VALUES ${sql.join(places, sql`, `)}) AS v(id, target_key, state)
      WHERE o.id = v.id AND (o.target_key, o.state) IS DISTINCT FROM (v.target_key, v.state)
    `);
  }
  for (let start = 0; start < overrides.length; start += SAVE_CHUNK_SIZE) {
    const chunk = overrides.slice(start, start + SAVE_CHUNK_SIZE);
    await tx.execute(sql`
      UPDATE ${schema.catalogOverrides} AS o
      SET target_key = v.target_key,
        season_number = v.season_number,
        episode_number = v.episode_number,
        anchor = v.anchor,
        state = v.state,
        value = v.value,
        source_value = v.source_value,
        source_changed_at = v.source_changed_at,
        source_seen_at = CASE WHEN v.state = ${OverrideState.ACTIVE} THEN v.now ELSE o.source_seen_at END,
        detached_at = v.detached_at,
        detached_reason = v.detached_reason,
        head_seq = v.head_seq,
        updated_at = v.now
      FROM (VALUES ${sql.join(
        chunk.map((override) => toValuesRow(override, now)),
        sql`, `,
      )}) AS v(id, target_key, season_number, episode_number, anchor, state, value, source_value,
        source_changed_at, detached_at, detached_reason, head_seq, now)
      WHERE o.id = v.id
    `);
  }
}

function toValuesRow(override: StoredOverride, now: Date): SQL {
  const { seasonNumber, episodeNumber } = toAddressColumns(override.address);
  const cells = [
    sql`${override.id}::uuid`,
    sql`${toTargetKey(override.mediaItemId, override.address)}::text`,
    sql`${seasonNumber}::integer`,
    sql`${episodeNumber}::integer`,
    sql`${override.anchor && JSON.stringify(override.anchor)}::text::jsonb`,
    sql`${override.state}::text`,
    sql`to_jsonb(${override.value}::text)`,
    sql`to_jsonb(${override.sourceValue}::text)`,
    sql`${toMoment(override.sourceChangedAt)}::timestamptz`,
    sql`${toMoment(override.detachedAt)}::timestamptz`,
    sql`${override.detachedReason}::text`,
    sql`${override.headSeq}::integer`,
    sql`${toMoment(now)}::timestamptz`,
  ];
  return sql`(${sql.join(cells, sql`, `)})`;
}

function toMoment(date: Date | null): string | null {
  return date?.toISOString() ?? null;
}

export function toAddressColumns(address: EpisodeAddress | null) {
  return {
    seasonNumber: address?.seasonNumber ?? null,
    episodeNumber: address?.episodeNumber ?? null,
  };
}
