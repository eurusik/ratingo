import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import type * as schema from '@/database/schema';
import { RevisionOrigin, ValueOrigin } from '@/modules/fixes/domain/constants/override.constants';
import { HIDDEN_STILL } from '@/modules/fixes/domain/constants/still.constants';
import { FixConflict, FixConflictError } from '@/modules/fixes/domain/errors/fix.errors';
import {
  isStillHidden,
  readStoredStill,
  toNewStillOverride,
  toStillItemKey,
  toStillPath,
} from '@/modules/fixes/domain/policies/still-list.policy';
import { changeValue } from '@/modules/fixes/domain/policies/value-change.policy';
import type { SavedChange } from '@/modules/fixes/domain/repositories/fix.repository.interface';
import type {
  EditedStills,
  IStillRepository,
  SavedStillFix,
  StillFixCommand,
} from '@/modules/fixes/domain/repositories/still.repository.interface';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';

import { findFixesByClientKey, insertDirectFix } from '../stores/fixes.store';
import { insertOverride, loadStillOverrides, saveOverrides } from '../stores/overrides.store';
import { refuseInTransaction } from '../stores/refusal';
import { insertRevisions, listSavedChanges, listTextAuthors } from '../stores/revisions.store';
import { listBackdropPaths, showStills } from '../stores/stills.store';
import { findTitle } from '../stores/titles.store';
import { lockTitle, type FixesTransaction } from '../stores/transaction';

@Injectable()
export class DrizzleStillRepository implements IStillRepository {
  private readonly logger = new Logger(DrizzleStillRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  findEdits(mediaItemId: string): Promise<EditedStills> {
    return withDbError(
      'find edits of stills',
      this.logger,
      () =>
        this.db.transaction(
          async (tx) => {
            const { type, tmdbId } = await findTitle(tx, { mediaItemId, address: null });
            const overrides = await loadStillOverrides(tx, mediaItemId);
            const authors = await listTextAuthors(tx, overrides.filter(isStillHidden));
            return {
              title: { type, tmdbId },
              backdropPaths: await listBackdropPaths(tx, mediaItemId),
              edits: overrides.map((override) => ({
                path: toStillPath(override.itemKey),
                isHidden: isStillHidden(override),
                headSeq: override.headSeq,
                changedBy: authors.get(override.id) ?? null,
              })),
            };
          },
          { isolationLevel: 'repeatable read', accessMode: 'read only' },
        ),
      { mediaItemId },
    );
  }

  publish(command: StillFixCommand): Promise<SavedStillFix> {
    const { mediaItemId, path, clientKey, actorId } = command;
    return withDbError(
      'publish a still fix',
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
          return { title, change };
        }),
      { mediaItemId, path },
    );
  }

  private async change(
    tx: FixesTransaction,
    { mediaItemId, path, isHidden, expectedHeadSeq, clientKey, actorId, now }: StillFixCommand,
  ): Promise<SavedChange | null> {
    const overrides = await loadStillOverrides(tx, mediaItemId);
    const stored = overrides.find(({ itemKey }) => itemKey === toStillItemKey(path));
    if ((stored?.headSeq ?? 0) !== expectedHeadSeq) {
      throw new FixConflictError(FixConflict.HISTORY_CHANGED);
    }
    const row = stored ?? toNewStillOverride({ id: randomUUID(), mediaItemId, path });
    if (isStillHidden(row) === isHidden) return null;

    const shown = readStoredStill(row);
    const value = isHidden ? HIDDEN_STILL : null;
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
      base: { value: shown, origin: shown ? ValueOrigin.OVERRIDE : ValueOrigin.SOURCE },
      actorId,
      now,
    });
    if (stored) await saveOverrides(tx, [override], now);
    else await insertOverride(tx, override, now);
    const [saved] = await insertRevisions(tx, [revision]);
    await showStills(tx, mediaItemId, [
      ...overrides.filter(({ id }) => id !== override.id),
      override,
    ]);
    return saved;
  }
}
