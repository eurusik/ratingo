import schedulerConfig from './scheduler.config';

const ORIGINAL_ENV = process.env;

const jobsWith = (env: Record<string, string | undefined>) => {
  process.env = { ...ORIGINAL_ENV, ...env };
  return new Map(schedulerConfig().jobs.map((job) => [job.name, job.enabled]));
};

describe('scheduler config', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it.each([undefined, '', '  '])('turns off the Trakt jobs when TRAKT_CLIENT_ID is %p', (id) => {
    const jobs = jobsWith({ TRAKT_CLIENT_ID: id });

    expect(jobs.get('snapshots')).toBe(false);
    expect(jobs.get('anticipatedShows')).toBe(false);
    expect(jobs.get('trending')).toBe(true);
    expect(jobs.get('trackedShows')).toBe(true);
  });

  it('runs the Trakt jobs when TRAKT_CLIENT_ID is set', () => {
    const jobs = jobsWith({ TRAKT_CLIENT_ID: 'client-id' });

    expect(jobs.get('snapshots')).toBe(true);
    expect(jobs.get('anticipatedShows')).toBe(true);
  });

  it('samples release signals only when asked to', () => {
    const withKey = { TRAKT_CLIENT_ID: 'client-id' };
    const enabled = { SCHEDULER_INGESTION_RELEASE_SIGNALS_ENABLED: 'true' };

    expect(jobsWith(withKey).get('releaseSignals')).toBe(false);
    expect(jobsWith({ ...withKey, ...enabled }).get('releaseSignals')).toBe(true);
    expect(jobsWith({ ...enabled, TRAKT_CLIENT_ID: '' }).get('releaseSignals')).toBe(false);
  });

  it('says why each disabled job is off', () => {
    process.env = {
      ...ORIGINAL_ENV,
      TRAKT_CLIENT_ID: undefined,
      SCHEDULER_INGESTION_TRACKED_SHOWS_ENABLED: 'false',
    };
    const reasons = new Map(schedulerConfig().jobs.map((job) => [job.name, job.disabledReason]));

    expect(reasons.get('snapshots')).toBe('TRAKT_CLIENT_ID is not set');
    expect(reasons.get('trackedShows')).toBe('turned off by its ENABLED override');
    expect(reasons.get('trending')).toBeUndefined();
  });

  it('keeps an explicit ENABLED=false override even with the key set', () => {
    const jobs = jobsWith({
      TRAKT_CLIENT_ID: 'client-id',
      SCHEDULER_INGESTION_SNAPSHOTS_ENABLED: 'false',
    });

    expect(jobs.get('snapshots')).toBe(false);
  });
});
