import type { SourceWritesPort } from './source-writes';

interface Transactional {
  transaction: (run: (tx: never) => Promise<unknown>) => unknown;
}

export function createPlainSourceWrites(db: Transactional): SourceWritesPort {
  const run = (write: (tx: unknown) => Promise<unknown>) => db.transaction(write) as never;
  return {
    writeTitle: (_title, write) => run(write),
    writeEpisodeChanges: (changes, write) => run((tx) => write(tx, changes)),
  };
}
