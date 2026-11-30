import type { LauncherStatus } from '@/shared/api';

export type LauncherPhase = 'loading' | 'setup' | 'starting' | 'offline' | 'stuck';

export const OFFLINE_AFTER_FAILURES = 5;

export interface PhaseState {
  phase: LauncherPhase;
  failures: number;
}

export const INITIAL_PHASE_STATE: PhaseState = { phase: 'loading', failures: 0 };

export function phaseAfter(
  state: PhaseState,
  status: Exclude<LauncherStatus, 'site_ready'>,
): PhaseState {
  if (status === 'unreachable') {
    const failures = state.failures + 1;
    const isWaitingForSite = state.phase === 'starting';
    return {
      phase: !isWaitingForSite && failures >= OFFLINE_AFTER_FAILURES ? 'offline' : state.phase,
      failures,
    };
  }
  if (state.phase === 'starting') return { phase: 'starting', failures: 0 };
  return { phase: status, failures: 0 };
}

export const isPolling = (phase: LauncherPhase): boolean =>
  phase === 'loading' || phase === 'starting';
