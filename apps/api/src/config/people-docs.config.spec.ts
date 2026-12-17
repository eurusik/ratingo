import { DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE } from '@/modules/people/domain/constants/person-document.constants';

import { resolvePeopleDocsConfig } from './people-docs.config';

describe('people-docs.config', () => {
  it('keeps documents off with a small shadow sample and no cleanup by default', () => {
    expect(resolvePeopleDocsConfig({})).toEqual({
      readMode: 'off',
      shadowSample: DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE,
      unfollowedRowsCleanup: false,
    });
  });

  it.each(['off', 'shadow', 'on', ' ON '])('accepts the read mode %p', (raw) => {
    expect(resolvePeopleDocsConfig({ PEOPLE_DOCS_READ: raw }).readMode).toBe(
      raw.trim().toLowerCase(),
    );
  });

  it('falls back to off for an unknown read mode', () => {
    expect(resolvePeopleDocsConfig({ PEOPLE_DOCS_READ: 'yes' }).readMode).toBe('off');
  });

  it.each([
    ['0', 0],
    ['1', 1],
    ['0.25', 0.25],
    ['2', DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE],
    ['-1', DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE],
    ['abc', DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE],
  ])('reads the shadow sample %p as %p', (raw, sample) => {
    expect(resolvePeopleDocsConfig({ PEOPLE_DOCS_SHADOW_SAMPLE: raw }).shadowSample).toBe(sample);
  });

  it('turns the cleanup on only for an explicit true', () => {
    expect(
      resolvePeopleDocsConfig({ PEOPLE_UNFOLLOWED_ROWS_CLEANUP: 'true' }).unfollowedRowsCleanup,
    ).toBe(true);
    expect(
      resolvePeopleDocsConfig({ PEOPLE_UNFOLLOWED_ROWS_CLEANUP: '1' }).unfollowedRowsCleanup,
    ).toBe(false);
  });
});
