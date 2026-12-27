import { readdirSync, readFileSync } from 'node:fs';
import * as path from 'node:path';

import { extractRuleSection } from '../../domain/policies/rule-section';
import { parseRule } from '../../domain/policies/rule-selector';

import { FolderCheckSourceAdapter } from './folder.check-source-adapter';

const HAPPY_ROOT = path.resolve(__dirname, '../../../../..');
const CHECKS_PATH = path.join(HAPPY_ROOT, 'agent/checks');
const RULES_PATH = path.resolve(HAPPY_ROOT, '../../../.claude/rules');

const readRepositoryRules = () =>
  readdirSync(RULES_PATH).map((file) =>
    parseRule({ path: file, content: readFileSync(path.join(RULES_PATH, file), 'utf8') }),
  );

describe('rules named by the published checks', () => {
  it('exist in the repository rules', async () => {
    const rules = readRepositoryRules();
    const checks = (await FolderCheckSourceAdapter.load(CHECKS_PATH)).list();
    const missing = checks
      .filter(({ rule }) => rule !== null && extractRuleSection(rules, rule) === null)
      .map(({ id, rule }) => `${id}: ${rule?.file}#${rule?.heading}`);

    expect(checks.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
