import { Inject, Injectable, Logger } from '@nestjs/common';

import { eq } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type ISignedInDevicesPort } from '@/modules/auth/domain/ports/signed-in-devices.port';

@Injectable()
export class DrizzleSignedInDevicesAdapter implements ISignedInDevicesPort {
  private readonly logger = new Logger(DrizzleSignedInDevicesAdapter.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async forgetAll(userId: string): Promise<void> {
    await withDbError(
      'forget push devices of a signed-out user',
      this.logger,
      () =>
        this.db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId)),
      { userId },
    );
  }
}
