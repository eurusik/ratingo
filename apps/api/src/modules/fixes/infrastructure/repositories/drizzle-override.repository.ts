import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, count, eq, exists, gt, isNull, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { FixEntityKind } from '@/modules/fixes/domain/constants/fix.constants';
import {
  AnchorVerdict,
  OverrideState,
  type OverrideStateType,
} from '@/modules/fixes/domain/constants/override.constants';
import { toPlaceKey } from '@/modules/fixes/domain/entities/catalog-text.entity';
import type { SourceEpisode } from '@/modules/fixes/domain/entities/episode-anchor.entity';
import type { StoredOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import type {
  StoredTitle,
  TitleIdentity,
} from '@/modules/fixes/domain/entities/title-identity.entity';
import { healDriftedTexts } from '@/modules/fixes/domain/policies/drift.policy';
import { captureAnchor, checkAnchor } from '@/modules/fixes/domain/policies/episode-anchor.policy';
import {
  planPublication,
  type PublicationPlan,
  type PublicationTarget,
} from '@/modules/fixes/domain/policies/publication.policy';
import type {
  HealedTitle,
  IOverrideRepository,
  OverrideTarget,
  PublishCommand,
  PublishedOverride,
} from '@/modules/fixes/domain/repositories/override.repository.interface';

import { readCatalogTexts, writeCatalogTexts } from '../stores/catalog-texts.store';
import {
  insertOverride,
  insertRevisions,
  loadOverrides,
  saveOverrides,
} from '../stores/overrides.store';
import { lockTitle, type FixesTransaction } from '../stores/transaction';

@Injectable()
export class DrizzleOverrideRepository implements IOverrideRepository {
  private readonly logger = new Logger(DrizzleOverrideRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  publish({ target, value, actorId, now }: PublishCommand): Promise<PublishedOverride | null> {
    const { mediaItemId } = target;
    return withDbError(
      'publish override',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const title = await this.findTitle(tx, target);
          await lockTitle(tx, title);

          const { texts, episodes } = await readCatalogTexts(tx, mediaItemId, {
            withEpisodes: target.address !== null,
          });
          const stored = texts.get(toPlaceKey(target));
          if (!stored) throw toNotFound(target);

          const key = toPlaceKey(target);
          const current =
            (await loadOverrides(tx, mediaItemId)).find(
              (override) =>
                override.state !== OverrideState.DETACHED && toPlaceKey(override) === key,
            ) ?? null;
          const plan = planPublication({
            target: toPublicationTarget(target, episodes),
            current,
            currentVerdict: checkPlace(current, episodes),
            storedText: stored.text,
            value,
            actorId,
            now,
          });
          if (plan === null) return null;

          await this.savePlan(tx, plan, { currentId: current?.id, now });
          await writeCatalogTexts(tx, mediaItemId, [{ ...target, text: plan.text }]);
          const { published } = plan;
          return published && { overrideId: published.id, seq: published.headSeq };
        }),
      { mediaItemId, field: target.field },
    );
  }

  private async findTitle(tx: FixesTransaction, target: OverrideTarget): Promise<TitleIdentity> {
    const titles = await tx
      .select({ type: schema.mediaItems.type, tmdbId: schema.mediaItems.tmdbId })
      .from(schema.mediaItems)
      .where(
        and(eq(schema.mediaItems.id, target.mediaItemId), isNull(schema.mediaItems.deletedAt)),
      );
    const title = titles.at(0);
    if (!title) throw toNotFound(target);
    return title;
  }

  private async savePlan(
    tx: FixesTransaction,
    { displaced, published, revisions }: PublicationPlan,
    { currentId, now }: { currentId: string | undefined; now: Date },
  ): Promise<void> {
    if (displaced) await saveOverrides(tx, [displaced], now);
    if (published && published.id === currentId) await saveOverrides(tx, [published], now);
    else if (published) await insertOverride(tx, published, now);
    await insertRevisions(tx, revisions);
  }

  findTitlesWithOurTexts({
    after,
    limit,
  }: {
    after: string | null;
    limit: number;
  }): Promise<StoredTitle[]> {
    const ourTexts = this.db
      .select({ id: schema.catalogOverrides.id })
      .from(schema.catalogOverrides)
      .where(
        and(
          eq(schema.catalogOverrides.mediaItemId, schema.mediaItems.id),
          sql`${schema.catalogOverrides.state} = 'active'`,
        ),
      );
    return withDbError('find titles with our texts', this.logger, () =>
      this.db
        .select({
          mediaItemId: schema.mediaItems.id,
          type: schema.mediaItems.type,
          tmdbId: schema.mediaItems.tmdbId,
        })
        .from(schema.mediaItems)
        .where(
          and(
            exists(ourTexts),
            isNull(schema.mediaItems.deletedAt),
            after === null ? undefined : gt(schema.mediaItems.id, after),
          ),
        )
        .orderBy(schema.mediaItems.id)
        .limit(limit),
    );
  }

  healTitle(title: StoredTitle, now: Date): Promise<HealedTitle> {
    const { mediaItemId } = title;
    return withDbError(
      'heal drifted overrides',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await lockTitle(tx, title);
          const overrides = await loadOverrides(tx, mediaItemId);
          const { texts, episodes } = await readCatalogTexts(tx, mediaItemId, {
            withEpisodes: overrides.some(({ address }) => address !== null),
          });
          const healed = healDriftedTexts(overrides, texts, episodes, now);
          await saveOverrides(tx, healed.overrides, now);
          await writeCatalogTexts(tx, mediaItemId, healed.written);
          return {
            healedIds: healed.overrides.map(({ id }) => id),
            sourceChangedIds: healed.sourceChangedIds,
            leftForSync: healed.leftForSync,
          };
        }),
      { mediaItemId },
    );
  }

  async countByState(state: OverrideStateType): Promise<number> {
    const [row] = await withDbError('count overrides', this.logger, () =>
      this.db
        .select({ total: count() })
        .from(schema.catalogOverrides)
        .where(eq(schema.catalogOverrides.state, state)),
    );
    return row.total;
  }
}

function toNotFound({ mediaItemId, address }: OverrideTarget): NotFoundException {
  return address === null
    ? new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Media not found', { mediaItemId })
    : new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Episode not found', {
        mediaItemId,
        ...address,
      });
}

function toPublicationTarget(
  target: OverrideTarget,
  episodes: readonly SourceEpisode[],
): PublicationTarget {
  const id = randomUUID();
  return target.address === null
    ? { ...target, id, entityKind: FixEntityKind.MEDIA, anchor: null }
    : {
        ...target,
        id,
        entityKind: FixEntityKind.EPISODE,
        anchor: captureAnchor(target.address, episodes),
      };
}

function checkPlace(current: StoredOverride | null, episodes: readonly SourceEpisode[]) {
  return !current?.address
    ? AnchorVerdict.MATCH
    : checkAnchor(current.anchor, current.address, { episodes, previousEpisodes: episodes })
        .verdict;
}
