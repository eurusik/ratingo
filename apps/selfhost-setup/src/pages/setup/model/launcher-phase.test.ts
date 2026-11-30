import {
  INITIAL_PHASE_STATE,
  isPolling,
  OFFLINE_AFTER_FAILURES,
  phaseAfter,
  type LauncherPhase,
  type PhaseState,
} from './launcher-phase';

const after = (state: PhaseState, ...statuses: Array<'setup' | 'starting' | 'unreachable'>) =>
  statuses.reduce(phaseAfter, state);

describe('launcher phase', () => {
  it('follows what the launcher says while the page loads', () => {
    expect(after(INITIAL_PHASE_STATE, 'setup').phase).toBe('setup');
    expect(after(INITIAL_PHASE_STATE, 'starting').phase).toBe('starting');
  });

  it('never goes back to the form once the start was accepted', () => {
    const starting: PhaseState = { phase: 'starting', failures: 0 };

    expect(after(starting, 'setup', 'unreachable', 'setup').phase).toBe('starting');
  });

  it('keeps waiting through the gap while the site takes over the port', () => {
    const starting: PhaseState = { phase: 'starting', failures: 0 };
    const manyFailures = Array.from(
      { length: OFFLINE_AFTER_FAILURES * 3 },
      () => 'unreachable' as const,
    );

    expect(after(starting, ...manyFailures).phase).toBe('starting');
  });

  it('says Ratingo is offline when it never answers on load, and recovers when it does', () => {
    const failures = Array.from({ length: OFFLINE_AFTER_FAILURES }, () => 'unreachable' as const);
    const almost = after(INITIAL_PHASE_STATE, ...failures.slice(1));
    const offline = after(INITIAL_PHASE_STATE, ...failures);

    expect(almost.phase).toBe('loading');
    expect(offline.phase).toBe('offline');
    expect(after(almost, 'setup')).toEqual({ phase: 'setup', failures: 0 });
  });

  it('polls only while loading or starting', () => {
    const phases: LauncherPhase[] = ['loading', 'setup', 'starting', 'offline', 'stuck'];

    expect(phases.filter(isPolling)).toEqual(['loading', 'starting']);
  });
});
