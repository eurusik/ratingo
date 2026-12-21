import { RedisPersonClientSyncBudgetAdapter } from './redis-person-client-sync-budget.adapter';

function build(taken: number) {
  const redis = { eval: jest.fn().mockResolvedValue(taken) };
  const clock = { now: () => new Date('2026-12-10T21:00:05.900Z') };
  return { redis, adapter: new RedisPersonClientSyncBudgetAdapter(redis as never, clock) };
}

describe('RedisPersonClientSyncBudgetAdapter', () => {
  it('counts the sync in the client window of the current minute, shared by every process', async () => {
    const { redis, adapter } = build(3);

    await expect(adapter.take('35.209.221.99')).resolves.toBe(3);

    const [script, keyCount, windowKey, ttl] = redis.eval.mock.calls[0];
    expect(keyCount).toBe(1);
    expect(windowKey).toBe('people:tmdb:client:35.209.221.99:29948940');
    expect(ttl).toBe('120');
    expect(script).toContain("redis.call('INCR', KEYS[1])");
    expect(script).toContain("redis.call('EXPIRE', KEYS[1], ARGV[1])");
  });
});
