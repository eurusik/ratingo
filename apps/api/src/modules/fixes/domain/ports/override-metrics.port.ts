export interface IOverrideMetrics {
  recordDrift(count: number): void;
}

export const OVERRIDE_METRICS_PORT = Symbol('OVERRIDE_METRICS_PORT');
