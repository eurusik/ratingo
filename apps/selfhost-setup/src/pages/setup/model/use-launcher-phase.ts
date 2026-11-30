import { useEffect, useState } from 'react';
import { fetchLauncherStatus } from '@/shared/api';
import {
  INITIAL_PHASE_STATE,
  isPolling,
  phaseAfter,
  type LauncherPhase,
  type PhaseState,
} from './launcher-phase';

const POLL_INTERVAL_MS = 3_000;
const STUCK_AFTER_MS = 15 * 60_000;

export function useLauncherPhase(openSite: () => void): {
  phase: LauncherPhase;
  showStarting: () => void;
} {
  const [state, setState] = useState<PhaseState>(INITIAL_PHASE_STATE);
  const shouldPoll = isPolling(state.phase);

  useEffect(() => {
    if (!shouldPoll) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    const poll = async () => {
      const status = await fetchLauncherStatus();
      if (cancelled) return;
      if (status === 'site_ready') {
        openSite();
        return;
      }
      if (Date.now() - startedAt > STUCK_AFTER_MS) {
        setState((current) => ({ ...current, phase: 'stuck' }));
        return;
      }
      setState((current) => phaseAfter(current, status));
      timer = setTimeout(poll, POLL_INTERVAL_MS);
    };

    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shouldPoll, openSite]);

  return {
    phase: state.phase,
    showStarting: () => setState({ phase: 'starting', failures: 0 }),
  };
}
