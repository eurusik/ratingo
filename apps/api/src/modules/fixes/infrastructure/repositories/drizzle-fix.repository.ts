import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type { FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';
import { ImageOrigin } from '@/modules/fixes/domain/constants/image.constants';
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
import type { ChosenImage } from '@/modules/fixes/domain/entities/title-image.entity';
import {
  FixConflict,
  FixConflictError,
  FixValueProblem,
  InvalidFixValueError,
} from '@/modules/fixes/domain/errors/fix.errors';
import { captureAnchor, checkAnchor } from '@/modules/fixes/domain/policies/episode-anchor.policy';
import {
  isFactField,
  isPictureField,
  isStillField,
  isTextField,
  isTrailerField,
} from '@/modules/fixes/domain/policies/fix-field.registry';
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
import { readStoredStill } from '@/modules/fixes/domain/policies/still-list.policy';
import {
  followSource,
  readStoredTrailer,
  requireRoomForReturned,
} from '@/modules/fixes/domain/policies/trailer-change.policy';
import { listTrailers, toYoutubeKey } from '@/modules/fixes/domain/policies/trailer-list.policy';
import type {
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
import { publishUploads, rememberChosenImages } from '../stores/images.store';
import {
  insertOverride,
  loadOverrides,
  loadStillOverrides,
  saveOverrides,
} from '../stores/overrides.store';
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
import { showStills } from '../stores/stills.store';
import { findTitle, findUsCertification, toPlaceNotFound } from '../stores/titles.store';
import { readTrailers, showTrailers, toTrailerSources } from '../stores/trailers.store';
import { lockTitle, type FixesTransaction } from '../stores/transaction';

interface Place extends FixPlace {
  stored: StoredTexts;
  overrides: readonly StoredOverride[];
}

interface FoundRevert {
  mediaItemId: string;
  overrideId: string;
  history: readonly StoredRevision[];
  seq: number;
  command: RevertCommand;
}

@Injectable()
export class DrizzleFixRepository implements IFixRepository {
  private readonly logger = new Logger(DrizzleFixRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  describePlace(place: FixPlace): Promise<PlaceTexts> {
    const isTitle = place.address === null;
    return withDbError(
      'describe texts of a title or an episode',
      this.logger,
      () =>
        this.db.transaction(
          async (tx) => {
            await findTitle(tx, place);
            const opened = await openPlace(tx, place);
            const fields = listFieldsOf(place).filter((field) => hasField(opened, field));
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
              facts: fields.filter(isFactField).map(describe),
              usCertification: isTitle ? await findUsCertification(tx, place.mediaItemId) : null,
              trailerCount: isTitle ? await countShownTrailers(tx, place.mediaItemId) : null,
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
          if (repeated.length > 0) {
            const changes = await listSavedChanges(tx, repeated);
            return { title, changes, languageChanges: [] };
          }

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
          const publication = { mediaItemId: place.mediaItemId, actorId, now: command.now };
          const { uploads, others } = splitByOrigin(command.images);
          if (changes.length > 0) await rememberChosenImages(tx, others, publication);
          const languageChanges = await publishUploads(tx, uploads, publication);
          return { title, changes, languageChanges };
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

          const history = await loadHistory(tx, found.overrideId);
          const target = history.find(({ id }) => id === revisionId);
          if (!target) throw toRevisionNotFound(revisionId);
          const revert = { ...found, history, seq: target.seq, command };
          return { title, change: await this.revertField(tx, found.field, revert) };
        }),
      { revisionId },
    );
  }

  private revertField(
    tx: FixesTransaction,
    field: FixFieldType,
    revert: FoundRevert,
  ): Promise<SavedChange> {
    if (isTrailerField(field)) return this.revertTrailer(tx, revert);
    if (isStillField(field)) return this.revertStill(tx, revert);
    return this.revertText(tx, revert);
  }

  private async revertText(
    tx: FixesTransaction,
    { mediaItemId, overrideId, history, seq, command }: FoundRevert,
  ): Promise<SavedChange> {
    const overrides = await loadOverrides(tx, mediaItemId);
    const override = overrides.find(({ id }) => id === overrideId);
    if (!override) throw new FixConflictError(FixConflict.CANNOT_REVERT);
    const isShown = override.state !== OverrideState.DETACHED;
    const storedText = isShown ? await this.readShownText(tx, override) : null;
    const plan = planRevert({ ...command, override, storedText, history, seq });
    const saved = await this.saveRevert(tx, plan, { history, command });
    if (isShown) {
      const { field, address } = override;
      await writeCatalogTexts(tx, mediaItemId, [{ field, address, text: plan.text }]);
    }
    return saved;
  }

  private async revertTrailer(
    tx: FixesTransaction,
    { mediaItemId, overrideId, history, seq, command }: FoundRevert,
  ): Promise<SavedChange> {
    const before = await readTrailers(tx, mediaItemId);
    const stored = before.overrides.find(({ id }) => id === overrideId);
    if (!stored) throw new FixConflictError(FixConflict.CANNOT_REVERT);
    const override = followSource(stored, before.source);
    const storedText = readStoredTrailer(override, before.source);
    const plan = planRevert({ ...command, override, storedText, history, seq });
    const after = {
      ...before,
      overrides: before.overrides.map((row) => (row.id === overrideId ? plan.override : row)),
    };
    requireRoomForReturned(
      toTrailerSources(before),
      toTrailerSources(after),
      toYoutubeKey(override.itemKey),
    );
    const saved = await this.saveRevert(tx, plan, { history, command });
    await showTrailers(tx, mediaItemId, after);
    return saved;
  }

  private async revertStill(
    tx: FixesTransaction,
    { mediaItemId, overrideId, history, seq, command }: FoundRevert,
  ): Promise<SavedChange> {
    const overrides = await loadStillOverrides(tx, mediaItemId);
    const override = overrides.find(({ id }) => id === overrideId);
    if (!override) throw new FixConflictError(FixConflict.CANNOT_REVERT);
    const storedText = readStoredStill(override);
    const plan = planRevert({ ...command, override, storedText, history, seq });
    const saved = await this.saveRevert(tx, plan, { history, command });
    await showStills(
      tx,
      mediaItemId,
      overrides.map((row) => (row.id === overrideId ? plan.override : row)),
    );
    return saved;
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
    { override, revision, rewind }: RevertPlan,
    { history, command }: Pick<FoundRevert, 'history' | 'command'>,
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
    return saved;
  }
}

function splitByOrigin(images: readonly ChosenImage[]) {
  const isUpload = ({ origin }: ChosenImage) => origin === ImageOrigin.UPLOAD;
  return {
    uploads: images.filter(isUpload),
    others: images.filter((image) => !isUpload(image)),
  };
}

async function countShownTrailers(tx: FixesTransaction, mediaItemId: string): Promise<number> {
  return listTrailers(toTrailerSources(await readTrailers(tx, mediaItemId))).shown.length;
}

async function openPlace(tx: FixesTransaction, place: FixPlace): Promise<Place> {
  const { mediaItemId, address } = place;
  const stored = await readCatalogTexts(tx, mediaItemId, { withEpisodes: address !== null });
  return { ...place, stored, overrides: await loadOverrides(tx, mediaItemId) };
}

function hasField({ address, stored }: Place, field: FixFieldType): boolean {
  return address !== null || stored.texts.has(toPlaceKey({ field, address }));
}

function findShownText(place: Place, field: DirectChange['field']) {
  if (!hasField(place, field)) throw new InvalidFixValueError(field, FixValueProblem.WRONG_PLACE);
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

function toRevisionNotFound(revisionId: string): NotFoundException {
  return new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Change not found', { revisionId });
}
