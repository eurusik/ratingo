import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import type * as schema from '@/database/schema';
import {
  OverrideState,
  RevisionOrigin,
  ValueOrigin,
} from '@/modules/fixes/domain/constants/override.constants';
import type { TrailerOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import type {
  KnownTrailer,
  ModeratedTrailer,
  TitleTrailers,
  TrailerSummary,
} from '@/modules/fixes/domain/entities/trailer.entity';
import { FixConflict, FixConflictError } from '@/modules/fixes/domain/errors/fix.errors';
import {
  findTrailer,
  followSource,
  planTrailerChange,
  readStoredTrailer,
  toNewTrailerOverride,
} from '@/modules/fixes/domain/policies/trailer-change.policy';
import {
  listTrailers,
  toTrailerItemKey,
} from '@/modules/fixes/domain/policies/trailer-list.policy';
import { encodeTrailer } from '@/modules/fixes/domain/policies/trailer-value.policy';
import { changeValue } from '@/modules/fixes/domain/policies/value-change.policy';
import type { SavedChange } from '@/modules/fixes/domain/repositories/fix.repository.interface';
import type {
  ITrailerRepository,
  SavedTrailerFix,
  TrailerFixCommand,
} from '@/modules/fixes/domain/repositories/trailer.repository.interface';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';

import { findFixesByClientKey, insertDirectFix } from '../stores/fixes.store';
import { insertOverride, loadTrailerOverrides, saveOverrides } from '../stores/overrides.store';
import { refuseInTransaction } from '../stores/refusal';
import { insertRevisions, listSavedChanges, listTextAuthors } from '../stores/revisions.store';
import { findTitle } from '../stores/titles.store';
import {
  readTrailers,
  showTrailers,
  toTrailerSources,
  type StoredTrailers,
} from '../stores/trailers.store';
import { lockTitle, type FixesTransaction } from '../stores/transaction';

@Injectable()
export class DrizzleTrailerRepository implements ITrailerRepository {
  private readonly logger = new Logger(DrizzleTrailerRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  list(mediaItemId: string): Promise<TitleTrailers> {
    return this.read('list trailers of a title', mediaItemId, describeTrailers);
  }

  find(mediaItemId: string, key: string): Promise<KnownTrailer> {
    return this.read('find a trailer of a title', mediaItemId, async (tx) => {
      const trailers = await readTrailers(tx, mediaItemId);
      const { status, value } = findTrailer(toTrailerSources(trailers), key);
      const text = value && { name: value.name, language: value.language };
      return { status, text, headSeq: findRow(trailers, key)?.headSeq ?? 0 };
    });
  }

  publish(command: TrailerFixCommand): Promise<SavedTrailerFix> {
    const { mediaItemId, key, clientKey, actorId } = command;
    return withDbError(
      'publish a trailer fix',
      this.logger,
      () =>
        refuseInTransaction(this.db, async (tx) => {
          const title = await findTitle(tx, { mediaItemId, address: null });
          await lockTitle(tx, title);
          const repeated = await findFixesByClientKey(tx, {
            clientKey,
            authorId: actorId,
            targetKey: toTargetKey(mediaItemId, null),
          });
          const change =
            repeated.length > 0
              ? ((await listSavedChanges(tx, repeated)).at(0) ?? null)
              : await this.change(tx, command);
          return { title, change, trailers: await describeTrailers(tx, mediaItemId) };
        }),
      { mediaItemId, key },
    );
  }

  private read<Result>(
    operation: string,
    mediaItemId: string,
    work: (tx: FixesTransaction, mediaItemId: string) => Promise<Result>,
  ): Promise<Result> {
    return withDbError(
      operation,
      this.logger,
      () =>
        this.db.transaction(
          async (tx) => {
            await findTitle(tx, { mediaItemId, address: null });
            return work(tx, mediaItemId);
          },
          { isolationLevel: 'repeatable read', accessMode: 'read only' },
        ),
      { mediaItemId },
    );
  }

  private async change(
    tx: FixesTransaction,
    { mediaItemId, key, expectedHeadSeq, change, clientKey, actorId, now }: TrailerFixCommand,
  ): Promise<SavedChange | null> {
    const trailers = await readTrailers(tx, mediaItemId);
    const { source } = trailers;
    const stored = findRow(trailers, key);
    if ((stored?.headSeq ?? 0) !== expectedHeadSeq) {
      throw new FixConflictError(FixConflict.HISTORY_CHANGED);
    }
    const planned = planTrailerChange(toTrailerSources(trailers), key, change);
    if (planned === null) return null;

    const row = followSource(
      stored ?? toNewTrailerOverride({ id: randomUUID(), mediaItemId, key }),
      source,
    );
    const shown = readStoredTrailer(row, source);
    const value = encodeTrailer(planned);
    const fixId = randomUUID();
    const { override, revision } = changeValue(row, shown, {
      value,
      origin: RevisionOrigin.DIRECT,
      actorId,
      fixId,
      reason: null,
      restoresBeforeSeq: null,
    });
    await insertDirectFix(tx, {
      id: fixId,
      submissionId: randomUUID(),
      clientKey,
      target: row,
      value,
      base: {
        value: shown,
        origin: row.state === OverrideState.ACTIVE ? ValueOrigin.OVERRIDE : ValueOrigin.SOURCE,
      },
      actorId,
      now,
    });
    if (stored) await saveOverrides(tx, [override], now);
    else await insertOverride(tx, override, now);
    const [saved] = await insertRevisions(tx, [revision]);
    await showTrailers(tx, mediaItemId, {
      ...trailers,
      overrides: await loadTrailerOverrides(tx, mediaItemId),
    });
    return saved;
  }
}

function findRow({ overrides }: StoredTrailers, key: string): TrailerOverride | null {
  return overrides.find(({ itemKey }) => itemKey === toTrailerItemKey(key)) ?? null;
}

async function describeTrailers(tx: FixesTransaction, mediaItemId: string): Promise<TitleTrailers> {
  const trailers = await readTrailers(tx, mediaItemId);
  const { shown, hidden } = listTrailers(toTrailerSources(trailers));
  const authors = await listTextAuthors(
    tx,
    trailers.overrides.filter(({ state }) => state === OverrideState.ACTIVE),
  );
  const describe = (trailer: TrailerSummary): ModeratedTrailer => {
    const row = findRow(trailers, trailer.key);
    return {
      ...trailer,
      headSeq: row?.headSeq ?? 0,
      changedBy: (row && authors.get(row.id)) ?? null,
    };
  };
  return {
    shown: shown.map(describe),
    hidden: hidden.map(describe),
    originalLanguage: trailers.originalLanguage,
  };
}
