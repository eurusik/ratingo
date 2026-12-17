import { Logger } from '@nestjs/common';

import { resolvePeopleStubsConfig } from '@/config/people-stubs.config';
import { PERSON_STUB_SHADOW_OUTCOME } from '@/modules/people/domain/constants/person-stub.constants';
import { type Person, type PersonStub } from '@/modules/people/domain/entities/person';
import { unsavedPersonOf } from '@/modules/people/domain/policies/credited-person.policy';

import { PersonStubShadowService } from './person-stub-shadow.service';

const stubRow = (overrides: Partial<Person> = {}): Person => ({
  ...unsavedPersonOf({ tmdbId: 7, name: 'Kate Winslet', profilePath: '/kate.jpg' }),
  id: 'person-7',
  ...overrides,
});

describe('PersonStubShadowService', () => {
  const setup = (sample: number, identity: PersonStub | null | Error) => {
    const findCreditedIdentity = jest.fn(() =>
      identity instanceof Error ? Promise.reject(identity) : Promise.resolve(identity),
    );
    const metrics = { recordShadow: jest.fn(), recordCleanup: jest.fn() };
    const service = new PersonStubShadowService(
      { ...resolvePeopleStubsConfig({}), shadowSample: sample },
      { findCreditedIdentity } as never,
      metrics,
      () => 0.5,
    );
    return { service, metrics, findCreditedIdentity };
  };

  const settle = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation());
  afterEach(() => jest.restoreAllMocks());

  it('compares nothing while the sample is 0', async () => {
    const { service, findCreditedIdentity } = setup(0, null);

    service.compareInBackground(stubRow());
    await settle();

    expect(findCreditedIdentity).not.toHaveBeenCalled();
  });

  it('records a match when the credits describe the stub row the same way', async () => {
    const { service, metrics } = setup(1, {
      tmdbId: 7,
      name: 'Kate Winslet',
      profilePath: '/kate.jpg',
    });

    service.compareInBackground(stubRow());
    await settle();

    expect(metrics.recordShadow).toHaveBeenCalledWith(PERSON_STUB_SHADOW_OUTCOME.MATCH);
  });

  it('counts a stub with no credit row and logs it at debug, since the cleanup keeps it', async () => {
    const debug = jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    const { service, metrics } = setup(1, null);

    service.compareInBackground(stubRow());
    await settle();

    expect(metrics.recordShadow).toHaveBeenCalledWith(PERSON_STUB_SHADOW_OUTCOME.MISSING);
    expect(debug).toHaveBeenCalledWith(expect.objectContaining({ field: 'missing' }));
    expect(Logger.prototype.warn).not.toHaveBeenCalled();
  });

  it.each([
    [{ tmdbId: 7, name: 'Kate', profilePath: '/kate.jpg' }, PERSON_STUB_SHADOW_OUTCOME.NAME],
    [
      { tmdbId: 7, name: 'Kate Winslet', profilePath: null },
      PERSON_STUB_SHADOW_OUTCOME.PROFILE_PATH,
    ],
  ])('records which field would change without the row for %p', async (identity, outcome) => {
    const { service, metrics } = setup(1, identity);

    service.compareInBackground(stubRow());
    await settle();

    expect(metrics.recordShadow).toHaveBeenCalledWith(outcome);
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'people.stub.shadow_mismatch', tmdbId: 7 }),
    );
  });

  it('records a failure instead of throwing', async () => {
    const { service, metrics } = setup(1, new Error('db down'));

    service.compareInBackground(stubRow());
    await settle();

    expect(metrics.recordShadow).toHaveBeenCalledWith(PERSON_STUB_SHADOW_OUTCOME.FAILED);
  });

  it.each([
    ['a synced person', stubRow({ detailsSyncedAt: new Date('2026-12-01T00:00:00Z') })],
    [
      'a person served from the credits only',
      unsavedPersonOf({ tmdbId: 7, name: 'X', profilePath: null }),
    ],
  ])('skips %s', async (_label, person) => {
    const { service, findCreditedIdentity } = setup(1, null);

    service.compareInBackground(person);
    await settle();

    expect(findCreditedIdentity).not.toHaveBeenCalled();
  });
});
