import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type { FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';
import {
  AnchorVerdict,
  OverrideState,
  ValueOrigin,
  type AnchorVerdictType,
} from '@/modules/fixes/domain/constants/override.constants';
import { toPlaceKey } from '@/modules/fixes/domain/entities/catalog-text.entity';
import type {
  EpisodeAnchor,
  SourceEpisode,
} from '@/modules/fixes/domain/entities/episode-anchor.entity';
import type {
  FixPlace,
  PlaceText,
  PlaceTexts,
} from '@/modules/fixes/domain/entities/fix-place.entity';
import type { StoredOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import { FixConflict, FixConflictError } from '@/modules/fixes/domain/errors/fix.errors';
import { captureAnchor, checkAnchor } from '@/modules/fixes/domain/policies/episode-anchor.policy';
import { isPictureField, isTextField } from '@/modules/fixes/domain/policies/fix-field.registry';
import { listFieldsOf, toFixTarget } from '@/modules/fixes/domain/policies/fix-target.policy';
import {
  planPublication,
  type PublicationPlan,
} from '@/modules/fixes/domain/policies/publication.policy';
import {
  decideRewoundFix,
  planRevert,
  type RevertPlan,
} from '@/modules/fixes/domain/policies/revert.policy';
import type {
  ChangedTitle,
  DirectChange,
  DirectFixCommand,
  IFixRepository,
  RevertCommand,
  SavedChange,
  SavedFix,
  SavedRevert,
} from '@/modules/fixes/domain/repositories/fix.repository.interface';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';

import {
  readCatalogTexts,
  writeCatalogTexts,
  type StoredTexts,
} from '../stores/catalog-texts.store';
import {
  findFixesByClientKey,
  insertDirectFix,
  loadFixes,
  saveFixDecisions,
} from '../stores/fixes.store';
import { rememberChosenImages } from '../stores/images.store';
import { insertOverride, loadOverrides, saveOverrides } from '../stores/overrides.store';
import { refuseInTransaction } from '../stores/refusal';
import {
  findOverrideOfRevision,
  insertRevisions,
  listSavedChanges,
  listTextAuthors,
  loadHistory,
  markRewound,
  type StoredRevision,
} from '../stores/revisions.store';
import { lockTitle, type FixesTransaction } from '../stores/transaction';

interface Place extends FixPlace {
  stored: StoredTexts;
  overrides: readonly StoredOverride[];
}

@Injectable()
export class DrizzleFixRepository implements IFixRepository {
  private readonly logger = new Logger(DrizzleFixRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  describePlace(place: FixPlace): Promise<PlaceTexts> {
    return withDbError(
      'describe texts of a title or an episode',
      this.logger,
      () =>
        this.db.transaction(
          async (tx) => {
            await findTitle(tx, place);
            const opened = await openPlace(tx, place);
            const fields = listFieldsOf(place);
            const authors = await listTextAuthors(
              tx,
              fields.flatMap((field) => findShownText(opened, field).ours ?? []),
            );
            const describe = <Field extends FixFieldType>(field: Field): PlaceText<Field> => {
              const { text, sourceText, ours } = findShownText(opened, field);
              const changedBy = (ours && authors.get(ours.id)) ?? null;
              return { field, text, sourceText, isOurs: ours !== null, changedBy };
            };
            return {
              anchor: captureAnchorOf(opened),
              texts: fields.filter(isTextField).map(describe),
              pictures: fields.filter(isPictureField).map(describe),
            };
          },
          { isolationLevel: 'repeatable read', accessMode: 'read only' },
        ),
      { ...place },
    );
  }

  publishDirectly(command: DirectFixCommand): Promise<SavedFix> {
    const { place, clientKey, actorId } = command;
    return withDbError(
      'publish a direct fix',
      this.logger,
      () =>
        refuseInTransaction(this.db, async (tx) => {
          const title = await findTitle(tx, place);
          await lockTitle(tx, title);
          const repeated = await findFixesByClientKey(tx, {
            clientKey,
            authorId: actorId,
            targetKey: toTargetKey(place.mediaItemId, place.address),
          });
          if (repeated.length > 0) return { title, changes: await listSavedChanges(tx, repeated) };

          const opened = await openPlace(tx, place);
          if (!isSamePlace(command.anchor, opened)) {
            throw new FixConflictError(FixConflict.TARGET_CHANGED);
          }
          const submissionId = randomUUID();
          const changes: SavedChange[] = [];
          for (const change of command.changes) {
            changes.push(
              ...(await this.publishChange(tx, opened, change, { ...command, submissionId })),
            );
          }
          if (changes.length > 0) {
            await rememberChosenImages(tx, command.images, {
              mediaItemId: place.mediaItemId,
              actorId,
              now: command.now,
            });
          }
          return { title, changes };
        }),
      { ...place },
    );
  }

  revert(command: RevertCommand): Promise<SavedRevert> {
    const { revisionId } = command;
    return withDbError(
      'revert a change',
      this.logger,
      () =>
        refuseInTransaction(this.db, async (tx) => {
          const found = await findOverrideOfRevision(tx, revisionId);
          if (!found) throw toRevisionNotFound(revisionId);
          const title = await findTitle(tx, { mediaItemId: found.mediaItemId, address: null });
          await lockTitle(tx, title);

          const overrides = await loadOverrides(tx, found.mediaItemId);
          const override = overrides.find(({ id }) => id === found.overrideId);
          if (!override) throw new FixConflictError(FixConflict.CANNOT_REVERT);
          const history = await loadHistory(tx, override.id);
          const target = history.find(({ id }) => id === revisionId);
          if (!target) throw toRevisionNotFound(revisionId);

          const isShown = override.state !== OverrideState.DETACHED;
          const plan = planRevert({
            ...command,
            override,
            storedText: isShown ? await this.readShownText(tx, override) : null,
            history,
            seq: target.seq,
          });
          return { title, change: await this.saveRevert(tx, plan, { history, isShown, command }) };
        }),
      { revisionId },
    );
  }

  private async publishChange(
    tx: FixesTransaction,
    opened: Place,
    { field, seen, value }: DirectChange,
    { submissionId, clientKey, actorId, now }: DirectFixCommand & { submissionId: string },
  ): Promise<SavedChange[]> {
    const shown = findShownText(opened, field);
    if (shown.text !== seen) throw new FixConflictError(FixConflict.VALUE_CHANGED);

    const { current } = shown;
    const target = toFixTarget(opened, field, {
      id: randomUUID(),
      anchor: captureAnchorOf(opened),
    });
    const fixId = randomUUID();
    const plan = planPublication({
      target,
      current,
      currentVerdict: checkPlace(current, opened.stored.episodes),
      storedText: shown.text,
      value,
      actorId,
      fixId,
      now,
    });
    if (plan === null) return [];
    if (plan.published) {
      await insertDirectFix(tx, {
        id: fixId,
        submissionId,
        clientKey,
        target,
        value,
        base: { value: seen, origin: shown.ours ? ValueOrigin.OVERRIDE : ValueOrigin.SOURCE },
        actorId,
        now,
      });
    }
    const saved = await this.savePublication(tx, plan, { currentId: current?.id, now });
    await writeCatalogTexts(tx, opened.mediaItemId, [
      { field, address: opened.address, text: plan.text },
    ]);
    return saved.filter(({ overrideId }) => overrideId === plan.published?.id);
  }

  private async savePublication(
    tx: FixesTransaction,
    { displaced, published, revisions }: PublicationPlan,
    { currentId, now }: { currentId: string | undefined; now: Date },
  ): Promise<SavedChange[]> {
    if (displaced) await saveOverrides(tx, [displaced], now);
    if (published && published.id === currentId) await saveOverrides(tx, [published], now);
    else if (published) await insertOverride(tx, published, now);
    return insertRevisions(tx, revisions);
  }

  private async readShownText(
    tx: FixesTransaction,
    override: StoredOverride,
  ): Promise<string | null> {
    const { texts, episodes } = await readCatalogTexts(tx, override.mediaItemId, {
      withEpisodes: override.address !== null,
    });
    const stored = texts.get(toPlaceKey(override));
    if (!stored || checkPlace(override, episodes) === AnchorVerdict.MISMATCH) {
      throw new FixConflictError(FixConflict.TARGET_CHANGED);
    }
    return stored.text;
  }

  private async saveRevert(
    tx: FixesTransaction,
    { override, revision, text, rewind }: RevertPlan,
    {
      history,
      isShown,
      command,
    }: { history: readonly StoredRevision[]; isShown: boolean; command: RevertCommand },
  ): Promise<SavedChange> {
    const { actorId, reason, now } = command;
    const fixIdsOf = (seqs: readonly number[]) =>
      history.flatMap(({ seq, fixId }) => (fixId !== null && seqs.includes(seq) ? fixId : []));
    const cancelledFixIds = fixIdsOf(rewind.cancelledSeqs);
    const fixes = await loadFixes(tx, [...cancelledFixIds, ...fixIdsOf(rewind.returnedSeqs)]);
    const decisions = fixes.map((fix) =>
      decideRewoundFix(fix, { isCancelled: cancelledFixIds.includes(fix.id), actorId, reason }),
    );

    await saveOverrides(tx, [override], now);
    const [saved] = await insertRevisions(tx, [revision]);
    await markRewound(tx, { overrideId: override.id, seq: revision.seq }, rewind);
    await saveFixDecisions(tx, decisions, { actorId, reason, now });
    if (isShown) {
      const { field, address, mediaItemId } = override;
      await writeCatalogTexts(tx, mediaItemId, [{ field, address, text }]);
    }
    return saved;
  }
}

async function findTitle(tx: FixesTransaction, place: FixPlace): Promise<ChangedTitle> {
  const titles = await tx
    .select({
      type: schema.mediaItems.type,
      tmdbId: schema.mediaItems.tmdbId,
      slug: schema.mediaItems.slug,
    })
    .from(schema.mediaItems)
    .where(and(eq(schema.mediaItems.id, place.mediaItemId), isNull(schema.mediaItems.deletedAt)));
  const title = titles.at(0);
  if (!title) throw toPlaceNotFound(place);
  return title;
}

async function openPlace(tx: FixesTransaction, place: FixPlace): Promise<Place> {
  const { mediaItemId, address } = place;
  const stored = await readCatalogTexts(tx, mediaItemId, { withEpisodes: address !== null });
  return { ...place, stored, overrides: await loadOverrides(tx, mediaItemId) };
}

function findShownText(place: Place, field: DirectChange['field']) {
  const key = toPlaceKey({ field, address: place.address });
  const stored = place.stored.texts.get(key);
  if (!stored) throw toPlaceNotFound(place);
  const current =
    place.overrides.find(
      (override) => override.state !== OverrideState.DETACHED && toPlaceKey(override) === key,
    ) ?? null;
  const isOurs =
    current?.state === OverrideState.ACTIVE &&
    checkPlace(current, place.stored.episodes) !== AnchorVerdict.MISMATCH;
  const ours = isOurs ? current : null;
  return {
    field,
    text: stored.text,
    sourceText: ours ? ours.sourceValue : stored.text,
    current,
    ours,
  };
}

function captureAnchorOf({ address, stored }: Place): EpisodeAnchor | null {
  return address && captureAnchor(address, stored.episodes);
}

function isSamePlace(anchor: EpisodeAnchor | null, { address, stored }: Place): boolean {
  if (address === null || anchor === null) return address === null && anchor === null;
  const { episodes } = stored;
  const { verdict } = checkAnchor(anchor, address, { episodes, previousEpisodes: episodes });
  return verdict !== AnchorVerdict.MISMATCH && verdict !== AnchorVerdict.GONE;
}

function checkPlace(
  current: StoredOverride | null,
  episodes: readonly SourceEpisode[],
): AnchorVerdictType {
  return !current?.address
    ? AnchorVerdict.MATCH
    : checkAnchor(current.anchor, current.address, { episodes, previousEpisodes: episodes })
        .verdict;
}

function toPlaceNotFound({ mediaItemId, address }: FixPlace): NotFoundException {
  return address === null
    ? new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Media not found', { mediaItemId })
    : new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Episode not found', {
        mediaItemId,
        ...address,
      });
}

function toRevisionNotFound(revisionId: string): NotFoundException {
  return new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Change not found', { revisionId });
}
