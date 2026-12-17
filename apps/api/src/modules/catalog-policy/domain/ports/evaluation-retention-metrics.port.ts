export interface IEvaluationRetentionMetrics {
  recordPruned(evaluations: number): void;
  recordSupersededRuns(runs: number): void;
}

export const EVALUATION_RETENTION_METRICS_PORT = Symbol('EVALUATION_RETENTION_METRICS_PORT');
