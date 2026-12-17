import * as fc from 'fast-check';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import { DEFAULT_POLICY_VERSION, RunStatus } from '../constants/evaluation.constants';

import { planEvaluationRetention, type RetentionRun } from './evaluation-retention.policy';

const NOW = utcDateFromDayId('20261217');
const GRACE_DAYS = 7;

function daysAgo(days: number): Date {
  return addUtcDays(NOW, -days);
}

function targetOf(candidate: RetentionRun): number {
  return candidate.targetPolicyVersion ?? candidate.policyVersion;
}

function versionsOf(candidate: RetentionRun): number[] {
  return [targetOf(candidate), candidate.baselinePolicyVersion].filter(
    (version): version is number => version !== null,
  );
}

const run = (overrides: Partial<RetentionRun>): RetentionRun => ({
  id: 'run',
  status: RunStatus.PROMOTED,
  policyVersion: 1,
  targetPolicyVersion: null,
  baselinePolicyVersion: null,
  startedAt: daysAgo(30),
  promotedAt: null,
  ...overrides,
});

function plan(
  activeVersion: number,
  runs: RetentionRun[],
): ReturnType<typeof planEvaluationRetention> {
  return planEvaluationRetention({ activeVersion, runs, now: NOW, promotionGraceDays: GRACE_DAYS });
}

describe('planEvaluationRetention', () => {
  const activation = run({
    id: 'promote-12',
    targetPolicyVersion: 12,
    baselinePolicyVersion: 11,
    startedAt: daysAgo(21),
    promotedAt: daysAgo(20),
  });

  it('keeps only the placeholder and the active version once the grace period is over', () => {
    expect(plan(12, [activation])).toEqual({
      activeVersion: 12,
      keepVersions: [DEFAULT_POLICY_VERSION, 12],
      supersededRunIds: [],
    });
  });

  it('keeps the baseline of a promotion inside the grace period', () => {
    const fresh = { ...activation, promotedAt: daysAgo(2) };

    expect(plan(12, [fresh]).keepVersions).toEqual([0, 11, 12]);
  });

  it('keeps both sides of a running diff, also for a re-prepared older policy', () => {
    const rollback = run({
      id: 'rollback',
      status: RunStatus.RUNNING,
      targetPolicyVersion: 9,
      baselinePolicyVersion: 12,
      startedAt: daysAgo(1),
    });

    expect(plan(12, [activation, rollback]).keepVersions).toEqual([0, 9, 12]);
  });

  it('keeps a prepared run of a newer policy and never cancels it', () => {
    const next = run({
      id: 'next',
      status: RunStatus.PREPARED,
      targetPolicyVersion: 13,
      baselinePolicyVersion: 12,
      startedAt: daysAgo(40),
    });

    expect(plan(12, [activation, next])).toEqual({
      activeVersion: 12,
      keepVersions: [0, 12, 13],
      supersededRunIds: [],
    });
  });

  it('cancels prepared runs of older policies prepared before the active one was promoted', () => {
    const stale = run({
      id: 'stale-6',
      status: RunStatus.PREPARED,
      targetPolicyVersion: 6,
      baselinePolicyVersion: 2,
      startedAt: daysAgo(90),
    });

    expect(plan(12, [activation, stale])).toEqual({
      activeVersion: 12,
      keepVersions: [0, 12],
      supersededRunIds: ['stale-6'],
    });
  });

  it('keeps an older policy prepared after the active one was promoted (a rollback under review)', () => {
    const rollback = run({
      id: 'rollback',
      status: RunStatus.PREPARED,
      targetPolicyVersion: 11,
      baselinePolicyVersion: 12,
      startedAt: daysAgo(3),
    });

    expect(plan(12, [activation, rollback])).toEqual({
      activeVersion: 12,
      keepVersions: [0, 11, 12],
      supersededRunIds: [],
    });
  });

  it('cancels nothing when it cannot tell when the active policy was promoted', () => {
    const stale = run({
      id: 'stale',
      status: RunStatus.PREPARED,
      targetPolicyVersion: 4,
      baselinePolicyVersion: 2,
    });

    expect(plan(12, [stale])).toEqual({
      activeVersion: 12,
      keepVersions: [0, 2, 4, 12],
      supersededRunIds: [],
    });
  });

  it('protects the version of a legacy run that has no target version', () => {
    const legacy = run({
      id: 'legacy',
      status: RunStatus.RUNNING,
      policyVersion: 5,
      targetPolicyVersion: null,
    });

    expect(plan(12, [activation, legacy]).keepVersions).toEqual([0, 5, 12]);
  });

  it('does not let a promoted backfill of the active version move its activation time', () => {
    const backfill = run({
      id: 'backfill-12',
      targetPolicyVersion: 12,
      baselinePolicyVersion: 12,
      startedAt: daysAgo(3),
      promotedAt: daysAgo(3),
    });
    const preparedAfterActivation = run({
      id: 'rollback',
      status: RunStatus.PREPARED,
      targetPolicyVersion: 11,
      baselinePolicyVersion: 12,
      startedAt: daysAgo(10),
    });

    expect(plan(12, [activation, backfill, preparedAfterActivation]).supersededRunIds).toEqual([]);
  });

  const statusArb = fc.constantFrom(...Object.values(RunStatus));
  const versionArb = fc.option(fc.integer({ min: 1, max: 20 }), { nil: null });
  const dayArb = fc.integer({ min: 0, max: 120 });
  const runArb = fc.record({
    id: fc.uuid(),
    status: statusArb,
    policyVersion: fc.integer({ min: 1, max: 20 }),
    targetPolicyVersion: versionArb,
    baselinePolicyVersion: versionArb,
    startedAt: dayArb.map(daysAgo),
    promotedAt: fc.option(dayArb.map(daysAgo), { nil: null }),
  });
  const inputArb = fc.record({
    activeVersion: fc.integer({ min: 1, max: 20 }),
    runs: fc.array(runArb, { maxLength: 12 }),
  });

  it('always keeps the placeholder, the active version and every running run', () => {
    fc.assert(
      fc.property(inputArb, ({ activeVersion, runs }) => {
        const { keepVersions } = plan(activeVersion, runs);
        expect(keepVersions).toEqual(
          expect.arrayContaining([DEFAULT_POLICY_VERSION, activeVersion]),
        );
        const running = runs.filter((r) => r.status === RunStatus.RUNNING).flatMap(versionsOf);
        expect(keepVersions).toEqual(expect.arrayContaining(running));
      }),
    );
  });

  it('only ever cancels prepared runs of policies older than the active one', () => {
    fc.assert(
      fc.property(inputArb, ({ activeVersion, runs }) => {
        const { supersededRunIds } = plan(activeVersion, runs);
        for (const id of supersededRunIds) {
          const cancelled = runs.find((candidate) => candidate.id === id)!;
          expect(cancelled.status).toBe(RunStatus.PREPARED);
          expect(targetOf(cancelled)).toBeLessThan(activeVersion);
        }
      }),
    );
  });

  it('keeps both versions of every prepared run it does not cancel', () => {
    fc.assert(
      fc.property(inputArb, ({ activeVersion, runs }) => {
        const { keepVersions, supersededRunIds } = plan(activeVersion, runs);
        const kept = runs.filter(
          (r) => r.status === RunStatus.PREPARED && !supersededRunIds.includes(r.id),
        );
        expect(keepVersions).toEqual(expect.arrayContaining(kept.flatMap(versionsOf)));
      }),
    );
  });
});
