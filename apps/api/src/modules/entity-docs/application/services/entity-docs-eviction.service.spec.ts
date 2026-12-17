import { EntityDocsEvictionService } from './entity-docs-eviction.service';

describe('EntityDocsEvictionService', () => {
  const eviction = { evictedDocs: 3, evictedBytes: 900, remainingBytes: 100 };

  it('evicts down to the budget of the profile', async () => {
    const store = { evictToBudget: jest.fn().mockResolvedValue(eviction) };
    const service = new EntityDocsEvictionService(store as never, {
      profile: 'selfhost',
      budgetBytes: 1000,
    });

    await expect(service.evictToBudget()).resolves.toEqual(eviction);
    expect(store.evictToBudget).toHaveBeenCalledWith(1000);
  });

  it('does nothing without a budget', async () => {
    const store = { evictToBudget: jest.fn() };
    const service = new EntityDocsEvictionService(store as never, {
      profile: 'cloud',
      budgetBytes: null,
    });

    await expect(service.evictToBudget()).resolves.toBeNull();
    expect(store.evictToBudget).not.toHaveBeenCalled();
  });
});
