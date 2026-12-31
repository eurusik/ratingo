import { and, eq, inArray, sql } from 'drizzle-orm';

import * as schema from '@/database/schema';
import {
  FIX_OPERATION,
  FixReviewMode,
  type FixReviewModeType,
  type FixStateType,
} from '@/modules/fixes/domain/constants/fix.constants';
import type { ValueOriginType } from '@/modules/fixes/domain/constants/override.constants';
import type { RevisionReason } from '@/modules/fixes/domain/entities/override-revision.entity';
import type { StoredOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import { findFixWarnings } from '@/modules/fixes/domain/policies/fix-field.registry';
import {
  initialFixState,
  type DecidedFix,
} from '@/modules/fixes/domain/policies/fix-transition.policy';
import type { RewoundFix } from '@/modules/fixes/domain/policies/revert.policy';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';

import { toAddressColumns } from './overrides.store';
import type { FixesTransaction } from './transaction';

export interface StoredFix extends DecidedFix {
  id: string;
}

export interface NewDirectFix {
  id: string;
  submissionId: string;
  clientKey: string;
  target: Pick<
    StoredOverride,
    'mediaItemId' | 'entityKind' | 'field' | 'itemKey' | 'address' | 'anchor'
  >;
  value: string | null;
  base: { value: string | null; origin: ValueOriginType };
  actorId: string;
  now: Date;
}

export async function insertDirectFix(
  tx: FixesTransaction,
  { target, base, value, actorId, now, ...fix }: NewDirectFix,
): Promise<void> {
  const { address, ...place } = target;
  await tx.insert(schema.catalogFixes).values({
    ...place,
    ...fix,
    ...toAddressColumns(address),
    targetKey: toTargetKey(target.mediaItemId, address),
    op: FIX_OPERATION,
    authorId: actorId,
    proposedValue: value,
    baseValue: base.value,
    baseOrigin: base.origin,
    flags: findFixWarnings(target.field, value),
    state: initialFixState(FixReviewMode.DIRECT),
    reviewMode: FixReviewMode.DIRECT,
    decisionSeq: 1,
    notifiedSeq: 1,
    decidedBy: actorId,
    decidedAt: now,
    submittedAt: now,
  });
}

export async function findFixesByClientKey(
  tx: FixesTransaction,
  { clientKey, authorId, targetKey }: { clientKey: string; authorId: string; targetKey: string },
): Promise<string[]> {
  const rows = await tx
    .select({ id: schema.catalogFixes.id })
    .from(schema.catalogFixes)
    .where(
      and(
        eq(schema.catalogFixes.authorId, authorId),
        eq(schema.catalogFixes.clientKey, clientKey),
        eq(schema.catalogFixes.targetKey, targetKey),
      ),
    );
  return rows.map(({ id }) => id);
}

export async function loadFixes(
  tx: FixesTransaction,
  ids: readonly string[],
): Promise<StoredFix[]> {
  if (ids.length === 0) return [];
  const rows = await tx
    .select()
    .from(schema.catalogFixes)
    .where(inArray(schema.catalogFixes.id, [...ids]))
    .orderBy(schema.catalogFixes.id);
  return rows.map(({ id, state, reviewMode, authorId, decidedBy, decidedAt }) => ({
    id,
    state: state as FixStateType,
    reviewMode: reviewMode as FixReviewModeType,
    authorId,
    decidedById: decidedBy,
    decidedAt,
  }));
}

export async function saveFixDecisions(
  tx: FixesTransaction,
  decisions: readonly RewoundFix[],
  { actorId, reason, now }: { actorId: string; reason: RevisionReason; now: Date },
): Promise<void> {
  const { decisionSeq } = schema.catalogFixes;
  for (const { id, state, isOwn } of decisions) {
    await tx
      .update(schema.catalogFixes)
      .set({
        state,
        decisionSeq: sql`${decisionSeq} + 1`,
        ...(isOwn && { notifiedSeq: sql`${decisionSeq} + 1` }),
        decidedBy: actorId,
        decidedAt: now,
        reasonCode: reason.code,
        reasonNote: reason.note,
        updatedAt: now,
      })
      .where(eq(schema.catalogFixes.id, id));
  }
}
