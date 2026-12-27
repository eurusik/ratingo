import { Inject, Injectable, Logger } from '@nestjs/common';

import { eq } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { ONGOING_SHOW_STATUSES } from '@/modules/user-media/domain/constants/show-status.constants';
import { type IShowStatusPort } from '@/modules/user-media/domain/ports/show-status.port';

@Injectable()
export class DrizzleShowStatusAdapter implements IShowStatusPort {
  private readonly logger = new Logger(DrizzleShowStatusAdapter.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async isOngoing(showId: string): Promise<boolean> {
    const result = await withDbError(
      'check show ongoing status',
      this.logger,
      async () =>
        this.db
          .select({ status: schema.shows.status })
          .from(schema.shows)
          .where(eq(schema.shows.id, showId))
          .limit(1),
      { showId },
    );

    if (result.length === 0) return false;

    return ONGOING_SHOW_STATUSES.has(result[0].status ?? '');
  }
}
