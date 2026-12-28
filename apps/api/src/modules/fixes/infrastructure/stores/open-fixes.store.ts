import { and, eq, isNotNull, sql } from 'drizzle-orm';

import * as schema from '@/database/schema';
import {
  FIX_OPERATION,
  FixEntityKind,
  FixFlag,
} from '@/modules/fixes/domain/constants/fix.constants';
import type {
  EpisodeFixField,
  OpenEpisodeFix,
} from '@/modules/fixes/domain/entities/anchored-row.entity';
import {
  OpenFixMove,
  type OpenFixDecision,
} from '@/modules/fixes/domain/policies/open-fix-relocation.policy';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';

import type { FixesTransaction } from './transaction';

export const isWaitingForReview = sql`${schema.catalogFixes.state} = 'pending'`;

const flagsWithoutTargetProblems = sql`array_remove(array_remove(${schema.catalogFixes.flags}, ${FixFlag.TARGET_GONE}), ${FixFlag.TARGET_CHANGED})`;

export async function loadOpenEpisodeFixes(
  tx: FixesTransaction,
  mediaItemId: string,
): Promise<OpenEpisodeFix[]> {
  const rows = await tx
    .select()
    .from(schema.catalogFixes)
    .where(
      and(
        eq(schema.catalogFixes.mediaItemId, mediaItemId),
        isWaitingForReview,
        eq(schema.catalogFixes.entityKind, FixEntityKind.EPISODE),
        eq(schema.catalogFixes.op, FIX_OPERATION),
        isNotNull(schema.catalogFixes.anchor),
      ),
    )
    .orderBy(schema.catalogFixes.createdAt, schema.catalogFixes.id);
  return rows.flatMap(({ id, field, authorId, anchor, seasonNumber, episodeNumber }) =>
    anchor === null || seasonNumber === null || episodeNumber === null
      ? []
      : {
          id,
          field: field as EpisodeFixField,
          authorId,
          anchor,
          address: { seasonNumber, episodeNumber },
        },
  );
}

export async function saveOpenFixDecisions(
  tx: FixesTransaction,
  mediaItemId: string,
  decisions: readonly OpenFixDecision[],
): Promise<void> {
  const moving = decisions.filter((decision) => decision.move === OpenFixMove.RETARGET);
  for (const { id } of moving) {
    await tx
      .update(schema.catalogFixes)
      .set({ targetKey: `moving:${id}`, clientKey: sql`gen_random_uuid()` })
      .where(eq(schema.catalogFixes.id, id));
  }
  for (const decision of decisions) {
    await tx
      .update(schema.catalogFixes)
      .set(toChanges(mediaItemId, decision))
      .where(eq(schema.catalogFixes.id, decision.id));
  }
}

function toChanges(mediaItemId: string, decision: OpenFixDecision) {
  switch (decision.move) {
    case OpenFixMove.KEEP:
      return { anchor: decision.anchor, flags: flagsWithoutTargetProblems };
    case OpenFixMove.FLAG:
      return { flags: sql`array_append(${flagsWithoutTargetProblems}, ${decision.flag})` };
    case OpenFixMove.RETARGET:
      return {
        anchor: decision.anchor,
        flags: flagsWithoutTargetProblems,
        ...decision.to,
        targetKey: toTargetKey(mediaItemId, decision.to),
      };
  }
}
