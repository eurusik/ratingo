import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, exists, isNull, not, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MediaType } from '@/common/enums/media-type.enum';
import { chunksOf, firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type IMediaCreditsRepository } from '@/modules/catalog/domain/repositories/media-credits.repository.interface';
import { type TitleCreditsRecord } from '@/modules/catalog/domain/types/title-credits.types';
import { type DatabaseTransaction } from '@/modules/catalog/domain/types/transaction.type';
import { withShortCreditsFallback } from '@/modules/catalog/domain/utils/credit-fallback.utils';
import { limitStoredCredits } from '@/modules/catalog/domain/utils/stored-credits-limit.utils';
import {
  type FullCredits,
  MEDIA_CREDIT_KIND,
  type MediaCreditKind,
  type TitleCreditsRefreshTarget,
} from '@/modules/shared/contracts';

import {
  type MediaItemCreditInsert,
  type MediaItemCreditRow,
  sameCreditRows,
  shortCastCredits,
  shortCrewCredits,
  toCastInserts,
  toCrewInserts,
  toTitleCredits,
} from '../mappers/media-credit-rows.mapper';
import { CreditedPeopleQuery } from '../queries/shared/credited-people.query';
import { type DrizzleTransaction, toDrizzleTx } from '../utils/drizzle-transaction';

const INSERT_CHUNK_SIZE = 1000;

const { mediaItemCredits, mediaItems, shows } = schema;

@Injectable()
export class DrizzleMediaCreditsRepository implements IMediaCreditsRepository {
  private readonly logger = new Logger(DrizzleMediaCreditsRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly creditedPeople: CreditedPeopleQuery,
  ) {}

  async replace(tx: DatabaseTransaction, mediaItemId: string, full: FullCredits): Promise<void> {
    const drizzleTx = toDrizzleTx(tx);
    const credits = limitStoredCredits(full);
    if (credits.cast !== null) {
      await this.replaceKind(
        drizzleTx,
        mediaItemId,
        MEDIA_CREDIT_KIND.CAST,
        toCastInserts(mediaItemId, credits.cast),
      );
    }
    if (credits.crew !== null) {
      await this.replaceKind(
        drizzleTx,
        mediaItemId,
        MEDIA_CREDIT_KIND.CREW,
        toCrewInserts(mediaItemId, credits.crew),
      );
    }
  }

  async store(mediaItemId: string, credits: FullCredits): Promise<void> {
    await withDbError(
      'store title credits',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const locked = await tx
            .select({ id: mediaItems.id })
            .from(mediaItems)
            .where(eq(mediaItems.id, mediaItemId))
            .for('update');
          if (locked.length > 0) {
            await this.replace(tx, mediaItemId, credits);
          }
        }),
      { mediaItemId },
    );
  }

  async findBySlug(type: MediaType, slug: string): Promise<TitleCreditsRecord | null> {
    const title = await this.findReadyTitle(type, slug);
    if (title === undefined) {
      return null;
    }
    const rows = await this.findRows(title.id);
    const shortCredits = title.shortCredits ?? null;
    const shortMembers = [...(shortCredits?.cast ?? []), ...(shortCredits?.crew ?? [])];
    const people = await this.creditedPeople.fetch(
      [
        ...rows.map((row) => ({
          tmdbId: row.personTmdbId,
          name: row.name,
          profilePath: row.profilePath,
        })),
        ...shortMembers,
      ],
      { namesFrom: shortMembers },
    );
    return {
      totalEpisodes: title.totalEpisodes,
      credits: withShortCreditsFallback(toTitleCredits(rows, people), {
        cast: shortCastCredits(shortCredits, people),
        crew: shortCrewCredits(shortCredits, people),
      }),
    };
  }

  async findRefreshTarget(mediaItemId: string): Promise<TitleCreditsRefreshTarget | null> {
    const targets = await withDbError(
      'find title credits refresh target',
      this.logger,
      () =>
        this.db
          .select({
            mediaItemId: mediaItems.id,
            tmdbId: mediaItems.tmdbId,
            type: mediaItems.type,
            fullCreditsStored: sql<boolean>`exists (${this.storedCreditsOfTitle()})`,
          })
          .from(mediaItems)
          .where(and(eq(mediaItems.id, mediaItemId), this.isReadyTitle()))
          .limit(1),
      { mediaItemId },
    );
    return firstOrUndefined(targets) ?? null;
  }

  async findTitlesWithoutCredits(limit: number): Promise<string[]> {
    const titles = await withDbError(
      'find titles without credits',
      this.logger,
      () =>
        this.db
          .select({ id: mediaItems.id })
          .from(mediaItems)
          .where(and(this.isReadyTitle(), not(exists(this.storedCreditsOfTitle()))))
          .orderBy(
            sql`${mediaItems.trendingRank} asc nulls last`,
            sql`${mediaItems.popularity} desc nulls last`,
            asc(mediaItems.id),
          )
          .limit(limit),
      { limit },
    );
    return titles.map((title) => title.id);
  }

  private isReadyTitle() {
    return and(eq(mediaItems.ingestionStatus, IngestionStatus.READY), isNull(mediaItems.deletedAt));
  }

  private storedCreditsOfTitle() {
    return this.db
      .select({ one: sql`1` })
      .from(mediaItemCredits)
      .where(eq(mediaItemCredits.mediaItemId, mediaItems.id));
  }

  private async findReadyTitle(type: MediaType, slug: string) {
    const titles = await withDbError(
      'find title for credits',
      this.logger,
      () =>
        this.db
          .select({
            id: mediaItems.id,
            shortCredits: mediaItems.credits,
            totalEpisodes: shows.totalEpisodes,
          })
          .from(mediaItems)
          .leftJoin(shows, eq(shows.mediaItemId, mediaItems.id))
          .where(and(eq(mediaItems.type, type), eq(mediaItems.slug, slug), this.isReadyTitle()))
          .limit(1),
      { type, slug },
    );
    return firstOrUndefined(titles);
  }

  private findRows(mediaItemId: string): Promise<MediaItemCreditRow[]> {
    return withDbError(
      'find title credits',
      this.logger,
      () =>
        this.db
          .select()
          .from(mediaItemCredits)
          .where(eq(mediaItemCredits.mediaItemId, mediaItemId))
          .orderBy(asc(mediaItemCredits.kind), asc(mediaItemCredits.position)),
      { mediaItemId },
    );
  }

  private async replaceKind(
    tx: DrizzleTransaction,
    mediaItemId: string,
    kind: MediaCreditKind,
    next: readonly MediaItemCreditInsert[],
  ): Promise<void> {
    await withDbError(
      'replace title credits',
      this.logger,
      async () => {
        const ofKind = and(
          eq(mediaItemCredits.mediaItemId, mediaItemId),
          eq(mediaItemCredits.kind, kind),
        );
        const stored = await tx
          .select()
          .from(mediaItemCredits)
          .where(ofKind)
          .orderBy(asc(mediaItemCredits.position));
        if (sameCreditRows(stored, next)) {
          return;
        }
        await tx.delete(mediaItemCredits).where(ofKind);
        for (const chunk of chunksOf(next, INSERT_CHUNK_SIZE)) {
          await tx.insert(mediaItemCredits).values(chunk);
        }
      },
      { mediaItemId, kind, rows: next.length },
    );
  }
}
