import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import * as schema from '@/database/schema';

export interface RecordedQuery {
  sql: string;
  params: unknown[];
}

export interface RecordingDatabase {
  db: PostgresJsDatabase<typeof schema>;
  queries: RecordedQuery[];
}

export function recordingDatabase(rowsPerQuery: unknown[][][] = []): RecordingDatabase {
  const queries: RecordedQuery[] = [];
  const pending = [...rowsPerQuery];
  const client = {
    options: { parsers: {}, serializers: {} },
    unsafe: (sql: string, params: unknown[]) => {
      queries.push({ sql, params });
      const rows = pending.shift() ?? [];
      return Object.assign(Promise.resolve(rows), { values: () => Promise.resolve(rows) });
    },
  };
  return { db: drizzle(client as never, { schema }), queries };
}
