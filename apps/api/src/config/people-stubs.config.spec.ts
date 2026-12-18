import { resolvePeopleStubsConfig } from './people-stubs.config';

describe('people-stubs.config', () => {
  it('keeps the shadow, the cleanup and the start-up backfill off by default', () => {
    expect(resolvePeopleStubsConfig({})).toEqual({
      shadowSample: 0,
      cleanup: false,
      backfillOnStart: false,
    });
  });

  it.each([
    ['0.05', 0.05],
    ['1', 1],
    [' 0 ', 0],
    ['2', 0],
    ['-0.1', 0],
    ['many', 0],
  ])('reads the shadow sample %p as %p', (raw, sample) => {
    expect(resolvePeopleStubsConfig({ PEOPLE_STUBS_SHADOW_SAMPLE: raw }).shadowSample).toBe(sample);
  });

  it('turns the cleanup and the start-up backfill on only for true', () => {
    expect(
      resolvePeopleStubsConfig({
        PEOPLE_STUB_CLEANUP: 'TRUE',
        PEOPLE_STUB_BACKFILL_ON_START: 'true',
      }),
    ).toMatchObject({ cleanup: true, backfillOnStart: true });
    expect(resolvePeopleStubsConfig({ PEOPLE_STUB_CLEANUP: '1' }).cleanup).toBe(false);
  });
});
