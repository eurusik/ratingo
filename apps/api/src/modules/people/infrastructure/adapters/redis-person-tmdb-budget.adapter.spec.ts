import { RedisPersonTmdbBudgetAdapter } from './redis-person-tmdb-budget.adapter';

function build(answer: string) {
  const redis = {
    eval: jest.fn().mockResolvedValue(answer),
    set: jest.fn().mockResolvedValue('OK'),
    quit: jest.fn().mockResolvedValue('OK'),
    disconnect: jest.fn(),
  };
  const clock = { now: () => new Date('2026-12-10T21:00:05.900Z') };
  return { redis, adapter: new RedisPersonTmdbBudgetAdapter(redis as never, clock) };
}

describe('RedisPersonTmdbBudgetAdapter', () => {
  it('counts the token in the window of the current second, shared by every process', async () => {
    const { redis, adapter } = build('granted');

    await expect(adapter.tryTake()).resolves.toBe('granted');

    const [script, keyCount, pauseKey, windowKey, perSecond, ttl] = redis.eval.mock.calls[0];
    expect(keyCount).toBe(2);
    expect(pauseKey).toBe('people:tmdb:paused');
    expect(windowKey).toBe('people:tmdb:budget:1796936405');
    expect([perSecond, ttl]).toEqual(['2', '2']);
    expect(script).toContain("redis.call('EXISTS', KEYS[1])");
    expect(script).toContain("redis.call('INCR', KEYS[2])");
  });

  it.each(['over_budget', 'paused'])('passes the decision %s on', async (decision) => {
    await expect(build(decision).adapter.tryTake()).resolves.toBe(decision);
  });

  it('pauses every process for the given seconds', async () => {
    const { redis, adapter } = build('granted');

    await adapter.pause(30);

    expect(redis.set).toHaveBeenCalledWith('people:tmdb:paused', '1', 'EX', 30);
  });

  it('closes its connection when the module stops', async () => {
    const { redis, adapter } = build('granted');

    await adapter.onModuleDestroy();

    expect(redis.quit).toHaveBeenCalled();
  });
});
