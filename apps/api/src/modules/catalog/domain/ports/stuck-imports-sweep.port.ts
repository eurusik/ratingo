export const STUCK_IMPORTS_SWEEP = Symbol('STUCK_IMPORTS_SWEEP');

export interface StuckImportsSweepResult {
  checked: number;
  requeued: number;
  failed: number;
  errors: number;
}

export interface IStuckImportsSweep {
  execute(): Promise<StuckImportsSweepResult>;
}
