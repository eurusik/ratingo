import {
  DEFAULT_POLICY_VERSION,
  RunStatus,
  type RunStatusType,
} from '../constants/evaluation.constants';

const MS_PER_DAY = 86_400_000;

export const RUN_STATUSES_HOLDING_VERSIONS: readonly RunStatusType[] = [
  RunStatus.RUNNING,
  RunStatus.PREPARED,
  RunStatus.PROMOTED,
];

export interface RetentionRun {
  id: string;
  status: RunStatusType;
  policyVersion: number;
  targetPolicyVersion: number | null;
  baselinePolicyVersion: number | null;
  startedAt: Date;
  promotedAt: Date | null;
}

export interface EvaluationRetentionInput {
  activeVersion: number;
  runs: readonly RetentionRun[];
  now: Date;
  promotionGraceDays: number;
}

export interface EvaluationRetentionPlan {
  activeVersion: number;
  keepVersions: number[];
  supersededRunIds: string[];
}

export function planEvaluationRetention(input: EvaluationRetentionInput): EvaluationRetentionPlan {
  const activatedAt = activationTimeOf(input.activeVersion, input.runs);
  const supersededRunIds = input.runs
    .filter((run) => isSupersededPreparedRun(run, input.activeVersion, activatedAt))
    .map((run) => run.id);
  const superseded = new Set(supersededRunIds);
  const graceStart = input.now.getTime() - input.promotionGraceDays * MS_PER_DAY;
  const keep = new Set<number>([DEFAULT_POLICY_VERSION, input.activeVersion]);
  for (const run of input.runs) {
    if (isOpenRun(run, superseded) || isPromotedSince(run, graceStart)) {
      keep.add(targetVersionOf(run));
      addVersion(keep, run.baselinePolicyVersion);
    }
  }
  return {
    activeVersion: input.activeVersion,
    keepVersions: [...keep].sort((a, b) => a - b),
    supersededRunIds,
  };
}

export function arePromotedRunEvaluationsPruned(
  run: Pick<RetentionRun, 'status' | 'promotedAt'>,
  now: Date,
  promotionGraceDays: number,
): boolean {
  return (
    run.status === RunStatus.PROMOTED &&
    run.promotedAt !== null &&
    !isPromotedSince(run, now.getTime() - promotionGraceDays * MS_PER_DAY)
  );
}

function targetVersionOf(run: RetentionRun): number {
  return run.targetPolicyVersion ?? run.policyVersion;
}

function isBackfill(run: RetentionRun): boolean {
  return run.baselinePolicyVersion === targetVersionOf(run);
}

function activationTimeOf(activeVersion: number, runs: readonly RetentionRun[]): number | null {
  const promotions = runs.flatMap((run) =>
    targetVersionOf(run) === activeVersion && run.promotedAt !== null && !isBackfill(run)
      ? [run.promotedAt.getTime()]
      : [],
  );
  return promotions.length === 0 ? null : Math.max(...promotions);
}

function isSupersededPreparedRun(
  run: RetentionRun,
  activeVersion: number,
  activatedAt: number | null,
): boolean {
  return (
    activatedAt !== null &&
    run.status === RunStatus.PREPARED &&
    targetVersionOf(run) < activeVersion &&
    run.startedAt.getTime() < activatedAt
  );
}

function isOpenRun(run: RetentionRun, superseded: ReadonlySet<string>): boolean {
  return (
    run.status === RunStatus.RUNNING ||
    (run.status === RunStatus.PREPARED && !superseded.has(run.id))
  );
}

function isPromotedSince(run: Pick<RetentionRun, 'promotedAt'>, graceStart: number): boolean {
  return run.promotedAt !== null && run.promotedAt.getTime() >= graceStart;
}

function addVersion(keep: Set<number>, version: number | null): void {
  if (version !== null) {
    keep.add(version);
  }
}
