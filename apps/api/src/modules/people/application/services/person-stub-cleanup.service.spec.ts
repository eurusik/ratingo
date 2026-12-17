import { Logger } from '@nestjs/common';

import { utcDateFromDayId } from '@/common/utils/date.util';
import { resolvePeopleStubsConfig } from '@/config/people-stubs.config';
import { PERSON_STUB_CLEANUP_BATCH_SIZE } from '@/modules/people/domain/constants/person-stub.constants';

import { PersonStubCleanupService } from './person-stub-cleanup.service';

const NOW = utcDateFromDayId('20261217');

describe('PersonStubCleanupService', () => {
  const setup = (cleanup: boolean, deleteStubsCoveredByCredits = jest.fn()) => {
    const metrics = { recordShadow: jest.fn(), recordCleanup: jest.fn() };
    const service = new PersonStubCleanupService(
      { deleteStubsCoveredByCredits },
      metrics,
      { now: () => NOW },
      { ...resolvePeopleStubsConfig({}), cleanup },
    );
    return { service, metrics, deleteStubsCoveredByCredits };
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('deletes nothing unless PEOPLE_STUB_CLEANUP is on', async () => {
    const { service, deleteStubsCoveredByCredits } = setup(false);

    await service.deleteStubsCoveredByCredits();

    expect(deleteStubsCoveredByCredits).not.toHaveBeenCalled();
  });

  it('walks the stubs by id in windows until a window comes back short', async () => {
    const deleteStubsCoveredByCredits = jest
      .fn()
      .mockResolvedValueOnce({
        scanned: PERSON_STUB_CLEANUP_BATCH_SIZE,
        deleted: 900,
        lastPersonId: 'id-1000',
      })
      .mockResolvedValueOnce({ scanned: 12, deleted: 0, lastPersonId: 'id-1012' });
    const { service, metrics } = setup(true, deleteStubsCoveredByCredits);

    await service.deleteStubsCoveredByCredits();

    expect(deleteStubsCoveredByCredits.mock.calls).toEqual([
      [{ afterPersonId: null, limit: PERSON_STUB_CLEANUP_BATCH_SIZE, now: NOW }],
      [{ afterPersonId: 'id-1000', limit: PERSON_STUB_CLEANUP_BATCH_SIZE, now: NOW }],
    ]);
    expect(metrics.recordCleanup.mock.calls.flat()).toEqual([900]);
    expect(Logger.prototype.log).toHaveBeenCalledWith({
      message: 'people.stub_cleanup.finished',
      scanned: PERSON_STUB_CLEANUP_BATCH_SIZE + 12,
      deleted: 900,
    });
  });

  it('logs what it had deleted before a failing window without failing the credits cleanup', async () => {
    const deleteStubsCoveredByCredits = jest
      .fn()
      .mockResolvedValueOnce({
        scanned: PERSON_STUB_CLEANUP_BATCH_SIZE,
        deleted: 5,
        lastPersonId: 'id-1000',
      })
      .mockRejectedValueOnce(new Error('db down'));
    const { service } = setup(true, deleteStubsCoveredByCredits);

    await expect(service.deleteStubsCoveredByCredits()).resolves.toBeUndefined();
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'people.stub_cleanup.failed',
        scanned: PERSON_STUB_CLEANUP_BATCH_SIZE,
        deleted: 5,
      }),
    );
  });
});
