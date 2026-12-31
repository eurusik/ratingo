import { and, desc, eq, inArray } from 'drizzle-orm';

import * as schema from '@/database/schema';
import {
  FIX_OPERATION,
  FixEntityKind,
  type FixFieldType,
} from '@/modules/fixes/domain/constants/fix.constants';
import {
  ValueOrigin,
  type RevisionOriginType,
} from '@/modules/fixes/domain/constants/override.constants';
import type { OurTextAuthor } from '@/modules/fixes/domain/entities/fix-place.entity';
import type { OverrideRevision } from '@/modules/fixes/domain/entities/override-revision.entity';
import type { StoredOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import type { RevertibleChange } from '@/modules/fixes/domain/policies/revert.policy';
import {
  VALUE_CHANGE_ORIGINS,
  type Rewind,
} from '@/modules/fixes/domain/policies/revision-history.policy';
import type { SavedChange } from '@/modules/fixes/domain/repositories/fix.repository.interface';

import { toAddressColumns } from './overrides.store';
import type { FixesTransaction } from './transaction';

const REVISIONS_CHUNK_SIZE = 500;

export interface StoredRevision extends RevertibleChange {
  id: string;
  fixId: string | null;
}

export async function insertRevisions(
  tx: FixesTransaction,
  revisions: readonly OverrideRevision[],
): Promise<SavedChange[]> {
  const saved: SavedChange[] = [];
  for (let start = 0; start < revisions.length; start += REVISIONS_CHUNK_SIZE) {
    const rows = await tx
      .insert(schema.catalogRevisions)
      .values(revisions.slice(start, start + REVISIONS_CHUNK_SIZE).map(toRow))
      .returning(savedChange);
    saved.push(...rows.map(toSavedChange));
  }
  return saved;
}

const savedChange = {
  revisionId: schema.catalogRevisions.id,
  overrideId: schema.catalogRevisions.overrideId,
  seq: schema.catalogRevisions.seq,
  field: schema.catalogRevisions.field,
};

function toRow({ address, reason, ...revision }: OverrideRevision) {
  return {
    ...revision,
    ...toAddressColumns(address),
    entityKind: address === null ? FixEntityKind.MEDIA : FixEntityKind.EPISODE,
    op: FIX_OPERATION,
    authorId: revision.actorId,
    reasonCode: reason?.code ?? null,
    reasonNote: reason?.note ?? null,
  };
}

function toSavedChange({
  field,
  ...change
}: Omit<SavedChange, 'field'> & { field: string }): SavedChange {
  return { ...change, field: field as FixFieldType };
}

export async function listSavedChanges(
  tx: FixesTransaction,
  fixIds: readonly string[],
): Promise<SavedChange[]> {
  if (fixIds.length === 0) return [];
  const rows = await tx
    .select(savedChange)
    .from(schema.catalogRevisions)
    .where(inArray(schema.catalogRevisions.fixId, [...fixIds]));
  return rows.map(toSavedChange);
}

export async function listTextAuthors(
  tx: FixesTransaction,
  overrides: readonly Pick<StoredOverride, 'id'>[],
): Promise<Map<string, OurTextAuthor>> {
  if (overrides.length === 0) return new Map();
  const { overrideId, seq, createdAt, origin } = schema.catalogRevisions;
  const rows = await tx
    .selectDistinctOn([overrideId], {
      overrideId,
      username: schema.users.username,
      changedAt: createdAt,
    })
    .from(schema.catalogRevisions)
    .leftJoin(schema.users, eq(schema.users.id, schema.catalogRevisions.actorId))
    .where(
      and(
        inArray(
          overrideId,
          overrides.map(({ id }) => id),
        ),
        inArray(origin, [...VALUE_CHANGE_ORIGINS]),
      ),
    )
    .orderBy(overrideId, desc(seq));
  return new Map(rows.map(({ overrideId: id, ...author }) => [id, author]));
}

export async function findOverrideOfRevision(
  tx: FixesTransaction,
  revisionId: string,
): Promise<{ overrideId: string; mediaItemId: string; field: FixFieldType } | null> {
  const rows = await tx
    .select({
      overrideId: schema.catalogRevisions.overrideId,
      mediaItemId: schema.catalogOverrides.mediaItemId,
      field: schema.catalogOverrides.field,
    })
    .from(schema.catalogRevisions)
    .innerJoin(
      schema.catalogOverrides,
      eq(schema.catalogOverrides.id, schema.catalogRevisions.overrideId),
    )
    .where(eq(schema.catalogRevisions.id, revisionId));
  const row = rows.at(0);
  return row?.mediaItemId
    ? {
        overrideId: row.overrideId,
        mediaItemId: row.mediaItemId,
        field: row.field as FixFieldType,
      }
    : null;
}

export async function loadHistory(
  tx: FixesTransaction,
  overrideId: string,
): Promise<StoredRevision[]> {
  const rows = await tx
    .select()
    .from(schema.catalogRevisions)
    .where(eq(schema.catalogRevisions.overrideId, overrideId))
    .orderBy(schema.catalogRevisions.seq);
  return rows.map(({ id, seq, origin, restoresBeforeSeq, fixId, beforeOrigin, valueBefore }) => ({
    id,
    seq,
    origin: origin as RevisionOriginType,
    restoresBeforeSeq,
    fixId,
    replacedText: beforeOrigin === ValueOrigin.OVERRIDE ? valueBefore : null,
  }));
}

export async function markRewound(
  tx: FixesTransaction,
  { overrideId, seq }: { overrideId: string; seq: number },
  { cancelledSeqs, returnedSeqs }: Rewind,
): Promise<void> {
  const mark = (seqs: readonly number[], supersededBySeq: number | null) =>
    tx
      .update(schema.catalogRevisions)
      .set({ supersededBySeq })
      .where(
        and(
          eq(schema.catalogRevisions.overrideId, overrideId),
          inArray(schema.catalogRevisions.seq, [...seqs]),
        ),
      );
  if (cancelledSeqs.length > 0) await mark(cancelledSeqs, seq);
  if (returnedSeqs.length > 0) await mark(returnedSeqs, null);
}
