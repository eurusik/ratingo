import { Logger } from '@nestjs/common';

import { resolvePeopleStubsConfig } from '@/config/people-stubs.config';

import { CreditedPeopleStubShadow } from './credited-people-stub.shadow';

const members = [{ tmdbId: 1, name: 'Ann', profilePath: null }];
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('CreditedPeopleStubShadow', () => {
  const setup = (sample: number) => {
    const metrics = { record: jest.fn() };
    const shadow = new CreditedPeopleStubShadow(
      { ...resolvePeopleStubsConfig({}), shadowSample: sample },
      metrics,
      () => 0.5,
    );
    return { shadow, metrics };
  };

  beforeEach(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation());
  afterEach(() => jest.restoreAllMocks());

  it('builds nothing while the sample is 0', async () => {
    const { shadow } = setup(0);
    const withoutStubs = jest.fn();

    shadow.compareInBackground(members, new Map(), withoutStubs);
    await settle();

    expect(withoutStubs).not.toHaveBeenCalled();
  });

  it('records a match when removing the stub rows changes nothing', async () => {
    const { shadow, metrics } = setup(1);
    const served = new Map([[1, { name: 'Ann', profilePath: null, isStub: true }]]);

    shadow.compareInBackground(members, served, () => Promise.resolve(new Map()));
    await settle();

    expect(metrics.record).toHaveBeenCalledWith('match');
  });

  it('records the first field that would change without stub rows', async () => {
    const { shadow, metrics } = setup(1);
    const served = new Map([[1, { name: 'Ann', profilePath: '/stub.jpg', isStub: true }]]);

    shadow.compareInBackground(members, served, () => Promise.resolve(new Map()));
    await settle();

    expect(metrics.record).toHaveBeenCalledWith('profile_path');
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'catalog.credits.stub_shadow_mismatch', tmdbId: 1 }),
    );
  });

  it('records a failure instead of throwing', async () => {
    const { shadow, metrics } = setup(1);

    shadow.compareInBackground(members, new Map(), () => Promise.reject(new Error('db down')));
    await settle();

    expect(metrics.record).toHaveBeenCalledWith('failed');
  });
});
