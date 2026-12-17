import { ENTITY_DOCS_SELFHOST_BUDGET_BYTES } from '@/modules/entity-docs/domain/constants/entity-doc.constants';

import { resolveEntityDocsConfig } from './entity-docs.config';

describe('entity-docs.config', () => {
  it('has no document budget on Cloud, the default profile', () => {
    expect(resolveEntityDocsConfig({})).toEqual({ profile: 'cloud', budgetBytes: null });
    expect(resolveEntityDocsConfig({ RATINGO_PROFILE: 'unknown' }).budgetBytes).toBeNull();
  });

  it('caps documents at 200 MB on a self-host', () => {
    expect(resolveEntityDocsConfig({ RATINGO_PROFILE: 'selfhost' })).toEqual({
      profile: 'selfhost',
      budgetBytes: ENTITY_DOCS_SELFHOST_BUDGET_BYTES,
    });
    expect(ENTITY_DOCS_SELFHOST_BUDGET_BYTES).toBe(200 * 1024 * 1024);
  });
});
