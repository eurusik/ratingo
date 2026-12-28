import { sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { type MediaType } from '@/common/enums/media-type.enum';
import type * as schema from '@/database/schema';

export type FixesTransaction = Parameters<
  Parameters<PostgresJsDatabase<typeof schema>['transaction']>[0]
>[0];

export async function lockTitle(
  tx: FixesTransaction,
  { type, tmdbId }: { type: MediaType; tmdbId: number },
): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`catalog-title:${type}`}), ${tmdbId}::integer)`,
  );
}
