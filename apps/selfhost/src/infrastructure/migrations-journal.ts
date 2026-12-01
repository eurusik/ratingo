import { readFile } from 'node:fs/promises';

import { isRecord } from './files';

export class CorruptMigrationsJournalError extends Error {
  constructor(path: string) {
    super(`${path} is not a drizzle migrations journal. The image is damaged: pull it again.`);
    this.name = 'CorruptMigrationsJournalError';
  }
}

export const readJournalEntryCount = async (path: string): Promise<number> => {
  let journal: unknown;
  try {
    journal = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) throw new CorruptMigrationsJournalError(path);
    throw error;
  }
  if (!isRecord(journal) || !Array.isArray(journal.entries)) {
    throw new CorruptMigrationsJournalError(path);
  }
  return journal.entries.length;
};
