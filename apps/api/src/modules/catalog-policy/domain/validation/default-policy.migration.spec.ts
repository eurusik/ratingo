import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { validatePolicyOrThrow } from './policy.schema';

const MIGRATION = readFileSync(
  join(__dirname, '../../../../../drizzle_v2/0046_default_catalog_policy.sql'),
  'utf8',
);

const seededPolicy = (): unknown =>
  JSON.parse(MIGRATION.match(/'(\{[\s\S]*\})'::jsonb/)?.[1] ?? 'null');

describe('0046_default_catalog_policy', () => {
  it('seeds a policy the policy schema accepts', () => {
    expect(() => validatePolicyOrThrow(seededPolicy())).not.toThrow();
  });

  it('blocks Russian and Belarusian titles', () => {
    expect(validatePolicyOrThrow(seededPolicy()).blockedCountries).toEqual(
      expect.arrayContaining(['RU', 'BY']),
    );
  });

  it('has no global gate, so a TMDB-only install can still fill its catalog', () => {
    expect(validatePolicyOrThrow(seededPolicy()).globalRequirements).toBeUndefined();
  });

  it('only inserts when no policy exists yet', () => {
    expect(MIGRATION).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM "catalog_policies"\)/);
  });
});
