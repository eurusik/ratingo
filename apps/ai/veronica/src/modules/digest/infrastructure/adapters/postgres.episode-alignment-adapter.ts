import type { OnApplicationShutdown } from '@nestjs/common';

import type postgres from 'postgres';

import { connectReportingDatabase } from '@ratingo/ai-ops-tools';
import { MS_PER_DAY, MS_PER_SECOND } from '../../digest.constants';
import type { AlignedShow, EpisodeAlignmentStats } from '../../domain/entities/snapshot';
import type { SourceReading } from '../../domain/entities/source-reading';
import { available } from '../../domain/entities/source-reading';
import type { EpisodeAlignmentStatsPort } from '../../domain/ports/episode-alignment-stats.port';

const READER_CONNECTIONS = 1;
const MAX_LISTED_INCOMPLETE_SHOWS = 500;

interface AlignmentRow {
  aligned: number;
  incomplete: AlignedShow[];
}

export class PostgresEpisodeAlignmentAdapter
  implements EpisodeAlignmentStatsPort, OnApplicationShutdown
{
  static connect(readerDatabaseUrl: string): PostgresEpisodeAlignmentAdapter {
    return new PostgresEpisodeAlignmentAdapter(
      connectReportingDatabase(readerDatabaseUrl, READER_CONNECTIONS),
    );
  }

  constructor(private readonly sql: postgres.Sql) {}

  async readEpisodeAlignment(windowEndMs: number): Promise<SourceReading<EpisodeAlignmentStats>> {
    const windowStartEpochSeconds = (windowEndMs - MS_PER_DAY) / MS_PER_SECOND;
    const windowEndEpochSeconds = windowEndMs / MS_PER_SECOND;
    const [row] = await this.sql<AlignmentRow[]>`
      WITH aligned AS (
        SELECT title, aired, paired, followers
        FROM reporting.episode_alignment_coverage
        WHERE aired > 0
          AND aligned_at >= to_timestamp(${windowStartEpochSeconds}::double precision)
          AND aligned_at < to_timestamp(${windowEndEpochSeconds}::double precision)
      ),
      incomplete AS (
        SELECT title, aired, paired, followers
        FROM aligned
        WHERE paired < aired
        ORDER BY followers DESC, aired - paired DESC
        LIMIT ${MAX_LISTED_INCOMPLETE_SHOWS}
      )
      SELECT
        (SELECT count(*)::integer FROM aligned) AS aligned,
        coalesce(
          (SELECT json_agg(i ORDER BY i.followers DESC, i.aired - i.paired DESC) FROM incomplete i),
          '[]'::json
        ) AS incomplete`;
    return available({ aligned: row?.aligned ?? 0, incomplete: row?.incomplete ?? [] });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sql.end();
  }
}
