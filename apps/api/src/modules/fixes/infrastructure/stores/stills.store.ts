import { eq, sql } from 'drizzle-orm';

import * as schema from '@/database/schema';
import type { StillOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import {
  isSameHiddenList,
  listHiddenPaths,
} from '@/modules/fixes/domain/policies/still-list.policy';

import { loadStillOverrides } from './overrides.store';
import type { FixesTransaction } from './transaction';

export async function showStills(
  tx: FixesTransaction,
  mediaItemId: string,
  overrides: readonly StillOverride[],
): Promise<void> {
  const hidden = listHiddenPaths(overrides);
  await tx
    .update(schema.mediaItems)
    .set({ hiddenStills: hidden.length > 0 ? hidden : null, updatedAt: sql`now()` })
    .where(eq(schema.mediaItems.id, mediaItemId));
}

export async function listBackdropPaths(
  tx: FixesTransaction,
  mediaItemId: string,
): Promise<string[]> {
  const titles = await tx
    .select({
      backdropPath: schema.mediaItems.backdropPath,
      mobileBackdropPath: schema.mediaItems.mobileBackdropPath,
    })
    .from(schema.mediaItems)
    .where(eq(schema.mediaItems.id, mediaItemId));
  return titles
    .flatMap(({ backdropPath, mobileBackdropPath }) => [backdropPath, mobileBackdropPath])
    .filter((path) => path !== null);
}

export async function healStills(tx: FixesTransaction, mediaItemId: string): Promise<string[]> {
  const overrides = await loadStillOverrides(tx, mediaItemId);
  if (overrides.length === 0) return [];
  const [{ hiddenStills }] = await tx
    .select({ hiddenStills: schema.mediaItems.hiddenStills })
    .from(schema.mediaItems)
    .where(eq(schema.mediaItems.id, mediaItemId));
  if (isSameHiddenList(hiddenStills, listHiddenPaths(overrides))) return [];
  await showStills(tx, mediaItemId, overrides);
  return overrides.map(({ id }) => id);
}
