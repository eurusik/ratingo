import { Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';

import { OverrideDriftService } from './override-drift.service';

const NOW = new Date('2026-12-28T02:40:00Z');
const UNCHANGED = { healedIds: [], sourceChangedIds: [], leftForSync: 0, needsResync: false };

const titles = (count: number, from = 0) =>
  Array.from({ length: count }, (_, index) => ({
    mediaItemId: `media-${from + index}`,
    type: MediaType.SHOW,
    tmdbId: from + index,
  }));

describe('OverrideDriftService', () => {
  const overrides = { findTitlesWithOurTexts: jest.fn(), healTitle: jest.fn() };
  const metrics = { recordDrift: jest.fn() };
  const resync = { requestResync: jest.fn() };
  const config = { keepsOurTexts: true };
  let logged: Record<'error' | 'warn' | 'log', jest.SpyInstance>;
  let service: OverrideDriftService;

  beforeEach(() => {
    jest.resetAllMocks();
    config.keepsOurTexts = true;
    overrides.healTitle.mockResolvedValue(UNCHANGED);
    logged = {
      error: jest.spyOn(Logger.prototype, 'error').mockImplementation(),
      warn: jest.spyOn(Logger.prototype, 'warn').mockImplementation(),
      log: jest.spyOn(Logger.prototype, 'log').mockImplementation(),
    };
    service = new OverrideDriftService(overrides as never, metrics, resync, config, {
      now: () => NOW,
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('goes through all pages', async () => {
    overrides.findTitlesWithOurTexts
      .mockResolvedValueOnce(titles(500))
      .mockResolvedValueOnce(titles(1, 500));

    await service.healAll();

    expect(overrides.findTitlesWithOurTexts.mock.calls.map(([page]) => page.after)).toEqual([
      null,
      'media-499',
    ]);
    expect(overrides.healTitle).toHaveBeenCalledTimes(501);
    expect(metrics.recordDrift).not.toHaveBeenCalled();
  });

  it('counts what it put back and goes on after a failure', async () => {
    overrides.findTitlesWithOurTexts.mockResolvedValueOnce(titles(3));
    overrides.healTitle
      .mockRejectedValueOnce(new Error('deadlock'))
      .mockResolvedValueOnce({ ...UNCHANGED, healedIds: ['a', 'b'] })
      .mockResolvedValueOnce({ ...UNCHANGED, leftForSync: 1 });

    await service.healAll();

    expect(metrics.recordDrift.mock.calls).toEqual([[2]]);
    expect(logged.error.mock.calls).toEqual([
      [
        {
          message: 'overrides.drift_checked',
          titles: 3,
          failed: 1,
          healed: 2,
          sourceChanged: 0,
          leftForSync: 1,
          lastFailure: 'media media-0: deadlock',
        },
      ],
    ]);
  });

  it.each([
    { healedIds: ['a'], level: 'warn' as const },
    { healedIds: [], level: 'log' as const },
  ])('writes one line of level $level for the whole run', async ({ healedIds, level }) => {
    overrides.findTitlesWithOurTexts.mockResolvedValueOnce(titles(2));
    overrides.healTitle.mockResolvedValueOnce({ ...UNCHANGED, healedIds });

    await service.healAll();

    const lines = Object.entries(logged).flatMap(([name, spy]) => spy.mock.calls.map(() => name));
    expect(lines).toEqual([level]);
  });

  it('asks for a sync of a title whose list was put back from an old copy', async () => {
    const page = titles(2);
    overrides.findTitlesWithOurTexts.mockResolvedValueOnce(page);
    overrides.healTitle.mockResolvedValueOnce({
      ...UNCHANGED,
      healedIds: ['a'],
      needsResync: true,
    });

    await service.healAll();

    expect(resync.requestResync.mock.calls).toEqual([[page[0]]]);
  });

  it('does nothing while keeping our texts is switched off', async () => {
    config.keepsOurTexts = false;

    await service.healAll();

    expect(overrides.findTitlesWithOurTexts).not.toHaveBeenCalled();
  });
});
