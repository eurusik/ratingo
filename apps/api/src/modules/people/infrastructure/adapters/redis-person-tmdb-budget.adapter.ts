import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';

import IORedis from 'ioredis';

import { MS_PER_SECOND } from '@/common/constants';
import { PERSON_INTERACTIVE_SYNCS_PER_SECOND } from '@/modules/people/domain/constants/person-tmdb-budget.constants';
import {
  type IPersonTmdbBudget,
  PERSON_TMDB_BUDGET_DECISION,
  type PersonTmdbBudgetDecision,
} from '@/modules/people/domain/ports/person-tmdb-budget.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

export const PERSON_TMDB_BUDGET_REDIS_CLIENT = Symbol('PERSON_TMDB_BUDGET_REDIS_CLIENT');

export const PERSON_TMDB_BUDGET_COMMAND_TIMEOUT_MS = 250;

const PAUSE_KEY = 'people:tmdb:paused';
const WINDOW_KEY_PREFIX = 'people:tmdb:budget:';
const WINDOW_TTL_SECONDS = 2;

const LUA_TRY_TAKE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return '${PERSON_TMDB_BUDGET_DECISION.PAUSED}' end
local taken = redis.call('INCR', KEYS[2])
if taken == 1 then redis.call('EXPIRE', KEYS[2], ARGV[2]) end
if taken > tonumber(ARGV[1]) then return '${PERSON_TMDB_BUDGET_DECISION.OVER_BUDGET}' end
return '${PERSON_TMDB_BUDGET_DECISION.GRANTED}'
`;

@Injectable()
export class RedisPersonTmdbBudgetAdapter implements IPersonTmdbBudget, OnModuleDestroy {
  constructor(
    @Inject(PERSON_TMDB_BUDGET_REDIS_CLIENT)
    private readonly redis: IORedis,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => this.redis.disconnect());
  }

  async tryTake(): Promise<PersonTmdbBudgetDecision> {
    const second = Math.floor(this.clock.now().getTime() / MS_PER_SECOND);
    return (await this.redis.eval(
      LUA_TRY_TAKE,
      2,
      PAUSE_KEY,
      `${WINDOW_KEY_PREFIX}${second}`,
      String(PERSON_INTERACTIVE_SYNCS_PER_SECOND),
      String(WINDOW_TTL_SECONDS),
    )) as PersonTmdbBudgetDecision;
  }

  async pause(seconds: number): Promise<void> {
    await this.redis.set(PAUSE_KEY, '1', 'EX', seconds);
  }
}
