import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { withTempDir } from '../test-support/testing';

import { CorruptMigrationsJournalError, readJournalEntryCount } from './migrations-journal';

describe('readJournalEntryCount', () => {
  it('counts the migrations the image ships', () =>
    withTempDir(async (dir) => {
      const path = join(dir, '_journal.json');
      await writeFile(path, JSON.stringify({ entries: [{ idx: 0 }, { idx: 1 }] }));

      expect(await readJournalEntryCount(path)).toBe(2);
    }));

  it.each([
    ['broken JSON', '{"entries":'],
    ['no entries', '{"version":"7"}'],
    ['a list instead of a journal', '[]'],
  ])('refuses %s and names the file', (_case, content) =>
    withTempDir(async (dir) => {
      const path = join(dir, '_journal.json');
      await writeFile(path, content);

      await expect(readJournalEntryCount(path)).rejects.toThrow(CorruptMigrationsJournalError);
      await expect(readJournalEntryCount(path)).rejects.toThrow('_journal.json');
    }),
  );
});
