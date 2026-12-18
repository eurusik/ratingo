import { connectionEnv, pgDumpArgs } from './pg-dump.dumper';

describe('connectionEnv', () => {
  it('passes the connection through libpq variables so the password stays out of argv', () => {
    expect(
      connectionEnv('postgresql://postgres:p%40ss@postgres.railway.internal:5432/railway'),
    ).toEqual({
      PGHOST: 'postgres.railway.internal',
      PGPORT: '5432',
      PGUSER: 'postgres',
      PGPASSWORD: 'p@ss',
      PGDATABASE: 'railway',
    });
  });

  it('keeps the sslmode and leaves the default port to libpq', () => {
    expect(connectionEnv('postgres://u:p@db.example.com/app?sslmode=require')).toEqual({
      PGHOST: 'db.example.com',
      PGPORT: undefined,
      PGUSER: 'u',
      PGPASSWORD: 'p',
      PGDATABASE: 'app',
      PGSSLMODE: 'require',
    });
  });
});

describe('pgDumpArgs', () => {
  it('dumps a tar archive with the schema of excluded tables but none of their rows', () => {
    expect(pgDumpArgs(['entity_docs'])).toEqual([
      '--format=tar',
      '--exclude-table-data=entity_docs',
    ]);
  });

  it('dumps everything when nothing is excluded', () => {
    expect(pgDumpArgs([])).toEqual(['--format=tar']);
  });
});
