import { Inject, Injectable } from '@nestjs/common';

import IORedis from 'ioredis';

import { MS_PER_SECOND } from '@/common/constants';
import { PERSON_CLIENT_BUDGET_WINDOW_SECONDS } from '@/modules/people/domain/constants/person-tmdb-budget.constants';
import { type IPersonClientSyncBudget } from '@/modules/people/domain/ports/person-client-sync-budget.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { PERSON_TMDB_BUDGET_REDIS_CLIENT } from './redis-person-tmdb-budget.adapter';

const WINDOW_KEY_PREFIX = 'people:tmdb:client:';
const WINDOW_TTL_SECONDS = PERSON_CLIENT_BUDGET_WINDOW_SECONDS * 2;

const LUA_TAKE = `
local taken = redis.call('INCR', KEYS[1])
if taken == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return taken
`;

@Injectable()
export class RedisPersonClientSyncBudgetAdapter implements IPersonClientSyncBudget {
  constructor(
    @Inject(PERSON_TMDB_BUDGET_REDIS_CLIENT)
    private readonly redis: IORedis,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async take(clientKey: string): Promise<number> {
    const window = Math.floor(
      this.clock.now().getTime() / (PERSON_CLIENT_BUDGET_WINDOW_SECONDS * MS_PER_SECOND),
    );
    return Number(
      await this.redis.eval(
        LUA_TAKE,
        1,
        `${WINDOW_KEY_PREFIX}${clientKey}:${window}`,
        String(WINDOW_TTL_SECONDS),
      ),
    );
  }
}
