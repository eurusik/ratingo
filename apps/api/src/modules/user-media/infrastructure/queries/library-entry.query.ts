import { and, eq } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import * as schema from '@/database/schema';
import { type UserMediaState } from '@/modules/user-media/domain/entities/user-media-state.entity';

export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type LibraryEntry = Pick<UserMediaState, 'state' | 'rating'> & { type: string };

export async function lockLibraryEntry(
  tx: Transaction,
  userId: string,
  mediaItemId: string,
): Promise<LibraryEntry | undefined> {
  return firstOrUndefined(
    await tx
      .select({
        state: schema.userMediaState.state,
        rating: schema.userMediaState.rating,
        type: schema.mediaItems.type,
      })
      .from(schema.userMediaState)
      .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.userMediaState.mediaItemId))
      .where(
        and(
          eq(schema.userMediaState.userId, userId),
          eq(schema.userMediaState.mediaItemId, mediaItemId),
        ),
      )
      .for('update', { of: schema.userMediaState }),
  );
}
