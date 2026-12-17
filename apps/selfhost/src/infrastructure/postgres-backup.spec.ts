import { dumpFormatArgs } from './postgres-backup';

describe('dumpFormatArgs', () => {
  it('dumps in custom format with the cached documents table but none of its rows', () => {
    expect(dumpFormatArgs('/data/backups/ratingo-manual.dump')).toEqual([
      '--format=custom',
      '--exclude-table-data=entity_docs',
      '--file=/data/backups/ratingo-manual.dump',
    ]);
  });
});
