import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, inArray, isNull, lt, notInArray, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type {
  PushDeviceOwner,
  PushDeviceRegistration,
} from '@/modules/user-actions/domain/push/push-device.entity';
import type { IPushDeviceRepository } from '@/modules/user-actions/domain/push/push-device.repository.interface';

const devices = schema.pushSubscriptions;
const sessions = schema.refreshTokens;

@Injectable()
export class DrizzlePushDeviceRepository implements IPushDeviceRepository {
  private readonly logger = new Logger(DrizzlePushDeviceRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async registerForLiveSession(
    { userId, sessionId }: PushDeviceOwner,
    registration: PushDeviceRegistration,
    now: Date,
  ): Promise<boolean> {
    return withDbError(
      'register push device',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const liveSession = await tx
            .select({ id: sessions.id })
            .from(sessions)
            .where(
              and(
                eq(sessions.id, sessionId),
                eq(sessions.userId, userId),
                isNull(sessions.revokedAt),
              ),
            )
            .for('share');
          if (liveSession.length === 0) return false;

          await tx
            .insert(devices)
            .values({
              userId,
              ...registration,
              createdAt: now,
              lastSeenAt: now,
              activeAt: now,
            })
            .onConflictDoUpdate({
              target: devices.endpoint,
              set: {
                userId,
                p256dh: registration.p256dh,
                auth: registration.auth,
                origin: registration.origin,
                timezone: registration.timezone,
                locale: registration.locale,
                lastSeenAt: now,
                activeAt: now,
                createdAt: sql`case when ${devices.userId} = excluded.user_id then ${devices.createdAt} else excluded.created_at end`,
              },
            });
          return true;
        }),
      { userId },
    );
  }

  async keepNewest(userId: string, limit: number): Promise<number> {
    return withDbError(
      'drop oldest push devices',
      this.logger,
      async () => {
        const newest = this.db
          .select({ id: devices.id })
          .from(devices)
          .where(eq(devices.userId, userId))
          .orderBy(desc(devices.lastSeenAt), desc(devices.id))
          .limit(limit);
        const dropped = await this.db
          .delete(devices)
          .where(and(eq(devices.userId, userId), notInArray(devices.id, newest)))
          .returning({ id: devices.id });
        return dropped.length;
      },
      { userId, limit },
    );
  }

  async remove(userId: string, endpoint: string): Promise<boolean> {
    return withDbError(
      'remove push device',
      this.logger,
      async () => {
        const removed = await this.db
          .delete(devices)
          .where(and(eq(devices.userId, userId), eq(devices.endpoint, endpoint)))
          .returning({ id: devices.id });
        return removed.length > 0;
      },
      { userId },
    );
  }

  async removeByIds(deviceIds: string[]): Promise<void> {
    if (deviceIds.length === 0) return;
    await withDbError(
      'remove expired push devices',
      this.logger,
      () => this.db.delete(devices).where(inArray(devices.id, deviceIds)),
      { count: deviceIds.length },
    );
  }

  async markActive(userId: string, now: Date, unlessSince: Date): Promise<void> {
    await withDbError(
      'mark push devices active',
      this.logger,
      () =>
        this.db
          .update(devices)
          .set({ activeAt: now })
          .where(and(eq(devices.userId, userId), lt(devices.activeAt, unlessSince))),
      { userId },
    );
  }
}
