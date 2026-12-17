import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type PersonStub } from '@/modules/people/domain/entities/person';
import {
  type ITitleCreditsRepository,
  type TitleCredits,
  type TitleCreditsPageQuery,
} from '@/modules/people/domain/repositories/title-credits.repository.interface';
import { type Credits } from '@/modules/shared/contracts';

import { CreditedIdentityQuery } from '../queries/credited-identity.query';

const { mediaItemCredits, mediaItems } = schema;

@Injectable()
export class DrizzleTitleCreditsRepository implements ITitleCreditsRepository {
  private readonly logger = new Logger(DrizzleTitleCreditsRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly creditedIdentity: CreditedIdentityQuery,
  ) {}

  async findByMediaItemId(mediaItemId: string): Promise<Credits | null> {
    const rows = await withDbError(
      'find title credits',
      this.logger,
      () =>
        this.db
          .select({ credits: mediaItems.credits })
          .from(mediaItems)
          .where(and(eq(mediaItems.id, mediaItemId), isNull(mediaItems.deletedAt)))
          .limit(1),
      { mediaItemId },
    );
    return firstOrUndefined(rows)?.credits ?? null;
  }

  findFullCreditPeople(mediaItemId: string): Promise<PersonStub[]> {
    return withDbError(
      'find full credit people of title',
      this.logger,
      () =>
        this.db
          .selectDistinctOn([mediaItemCredits.personTmdbId], {
            tmdbId: mediaItemCredits.personTmdbId,
            name: mediaItemCredits.name,
            profilePath: mediaItemCredits.profilePath,
          })
          .from(mediaItemCredits)
          .innerJoin(mediaItems, eq(mediaItems.id, mediaItemCredits.mediaItemId))
          .where(and(eq(mediaItemCredits.mediaItemId, mediaItemId), isNull(mediaItems.deletedAt)))
          .orderBy(
            asc(mediaItemCredits.personTmdbId),
            asc(mediaItemCredits.kind),
            asc(mediaItemCredits.position),
          ),
      { mediaItemId },
    );
  }

  findCreditedIdentity(personTmdbId: number): Promise<PersonStub | null> {
    return this.creditedIdentity.execute(personTmdbId);
  }

  findPage({ afterMediaItemId, limit }: TitleCreditsPageQuery): Promise<TitleCredits[]> {
    const conditions = [isNull(mediaItems.deletedAt)];
    if (afterMediaItemId !== null) {
      conditions.push(gt(mediaItems.id, afterMediaItemId));
    }
    return withDbError('find page of title credits', this.logger, () =>
      this.db
        .select({ mediaItemId: mediaItems.id, credits: mediaItems.credits })
        .from(mediaItems)
        .where(and(...conditions))
        .orderBy(asc(mediaItems.id))
        .limit(limit),
    );
  }
}
