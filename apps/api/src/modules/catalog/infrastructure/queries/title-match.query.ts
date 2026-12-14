import { Inject, Injectable, Logger } from '@nestjs/common';

import { type SQL, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import type * as schema from '@/database/schema';
import {
  type ITitleMatchPort,
  type TitleMatchCandidate,
} from '@/modules/catalog/domain/ports/title-match.port';
import {
  type TitleMatch,
  type TitleMatchColumns,
  titleMatchLateral,
  TitleSearchMode,
  type TitleSearchQuery,
  titleNames,
  toTitleMatch,
} from '@/modules/shared/title-search';

type TitleMatchRow = TitleMatchColumns & { key: string };

function classifySql(
  query: TitleSearchQuery,
  candidates: TitleMatchCandidate[],
  mode: TitleSearchMode,
): SQL {
  const names = titleNames(sql`c.title`, sql`c.original_title`);
  const payload = JSON.stringify(
    candidates.map((candidate) => ({
      key: candidate.key,
      title: candidate.title,
      original_title: candidate.originalTitle,
      release_year: candidate.releaseYear,
    })),
  );
  return sql`
    SELECT c.key, best.*
    FROM jsonb_to_recordset(${payload}::jsonb)
      AS c(key text, title text, original_title text, release_year int)
    CROSS JOIN LATERAL ${titleMatchLateral(names, sql`c.release_year`, query, mode)} AS best
  `;
}

@Injectable()
export class TitleMatchQuery implements ITitleMatchPort {
  private readonly logger = new Logger(TitleMatchQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async classify(
    query: TitleSearchQuery,
    candidates: TitleMatchCandidate[],
  ): Promise<Map<string, TitleMatch>> {
    if (candidates.length === 0) return new Map();
    const mode = query.isShort ? TitleSearchMode.STRONG : TitleSearchMode.ANY;
    return withDbError(
      'classify title matches',
      this.logger,
      async () => {
        const rows = await this.db.execute<TitleMatchRow>(classifySql(query, candidates, mode));
        return new Map(Array.from(rows).map((row) => [row.key, toTitleMatch(row)]));
      },
      { candidates: candidates.length },
    );
  }
}
