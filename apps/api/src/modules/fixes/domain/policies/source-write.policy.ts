import { FixField } from '../constants/fix.constants';
import {
  OverrideState,
  RevisionOrigin,
  ValueOrigin,
  type RevisionOriginType,
} from '../constants/override.constants';
import type { EpisodeOverride } from '../entities/anchored-row.entity';
import {
  indexCatalogTexts,
  toPlaceKey,
  type CatalogText,
  type CatalogTexts,
  type TextPlace,
} from '../entities/catalog-text.entity';
import { isSameAddress } from '../entities/episode-address.entity';
import type { EpisodeListing } from '../entities/episode-anchor.entity';
import type { OverrideRevision } from '../entities/override-revision.entity';
import type { EpisodeTextOverride, StoredOverride } from '../entities/stored-override.entity';

import {
  OverrideMove,
  planOverrideRelocation,
  type OverrideDecision,
} from './override-relocation.policy';
import { isLeftoverText, readSourceText, takeOffOurText } from './source-text.policy';

export interface TakenOffTexts {
  overrides: StoredOverride[];
  texts: CatalogTexts;
  written: CatalogText[];
  driftedIds: string[];
}

export interface SourceWrite {
  overrides: readonly StoredOverride[];
  before: CatalogTexts;
  after: CatalogTexts;
  listing: EpisodeListing | null;
  now: Date;
}

export interface SettledWrite {
  overrides: StoredOverride[];
  revisions: OverrideRevision[];
  written: CatalogText[];
  hasFreedPlaces: boolean;
  sourceChangedIds: string[];
}

interface MovedOverride {
  override: StoredOverride;
  origin: RevisionOriginType | null;
}

export function takeOffOurTexts(
  overrides: readonly StoredOverride[],
  texts: CatalogTexts,
): TakenOffTexts {
  const page = editTexts(texts);
  const driftedIds: string[] = [];
  const cleaned = overrides.map((override) => {
    const stored = page.read(override);
    if (override.state !== OverrideState.ACTIVE || override.value === null || !stored) {
      return override;
    }
    const { text, sourceValue, isDrifted } = takeOffOurText(
      { ...override, value: override.value },
      stored.text,
    );
    if (isDrifted) driftedIds.push(override.id);
    page.write(override, text);
    return { ...override, sourceValue };
  });
  return { overrides: cleaned, texts: page.texts, written: page.listWritten(), driftedIds };
}

export function putBackOurTexts({
  overrides,
  before,
  after,
  listing,
  now,
}: SourceWrite): SettledWrite {
  const page = editTexts(after);
  const decisions = decideMoves(overrides, listing);
  const hasFreedPlaces = freeLeftPlaces(overrides, decisions, listing, page);

  const settled: StoredOverride[] = [];
  const revisions: OverrideRevision[] = [];
  const sourceChangedIds: string[] = [];
  for (const stored of overrides) {
    const { override: moved, origin } = applyMove(stored, decisions.get(stored.id), now);
    const { override, isNoteworthy } = settleText(moved, {
      page,
      staleText: origin === null ? null : (before.get(toPlaceKey(moved))?.text ?? null),
      now,
    });
    if (isNoteworthy) sourceChangedIds.push(override.id);
    if (origin !== null) revisions.push(toMoveRevision(override, origin));
    if (stored.state !== OverrideState.DETACHED || origin !== null) settled.push(override);
  }
  return {
    overrides: settled,
    revisions,
    written: page.listWritten(),
    hasFreedPlaces,
    sourceChangedIds,
  };
}

function decideMoves(
  overrides: readonly StoredOverride[],
  listing: EpisodeListing | null,
): Map<string, OverrideDecision> {
  if (listing === null) return new Map();
  const decisions = planOverrideRelocation(overrides.filter(isLiveEpisodeOverride), listing);
  return new Map(decisions.map((decision) => [decision.id, decision]));
}

function isLiveEpisodeOverride(
  override: StoredOverride,
): override is EpisodeTextOverride & EpisodeOverride {
  return override.address !== null && override.state !== OverrideState.ARCHIVED;
}

function freeLeftPlaces(
  overrides: readonly StoredOverride[],
  decisions: ReadonlyMap<string, OverrideDecision>,
  listing: EpisodeListing | null,
  page: TextEditor,
): boolean {
  const left = overrides.filter((override) => {
    const decision = decisions.get(override.id);
    if (!decision || !('leavesStaleText' in decision) || !decision.leavesStaleText) return false;
    return isLeftoverText(page.read(override)?.text ?? null, override);
  });
  for (const override of left) page.write(override, findReplacementText(override, listing));
  return left.length > 0;
}

function findReplacementText(
  { field, address }: TextPlace,
  listing: EpisodeListing | null,
): string | null {
  if (field !== FixField.EPISODE_TITLE || address === null) return null;
  const episode = listing?.episodes.find((candidate) => isSameAddress(candidate, address));
  return episode?.originalTitle ?? null;
}

function applyMove(
  override: StoredOverride,
  decision: OverrideDecision | undefined,
  now: Date,
): MovedOverride {
  if (!decision || override.address === null) return { override, origin: null };
  const headSeq = override.headSeq + 1;
  switch (decision.move) {
    case OverrideMove.KEEP:
      return { override: { ...override, anchor: decision.anchor }, origin: null };
    case OverrideMove.ARCHIVE:
      return { override: { ...override, state: OverrideState.ARCHIVED }, origin: null };
    case OverrideMove.DETACH:
      return {
        override: {
          ...override,
          headSeq,
          state: OverrideState.DETACHED,
          detachedAt: now,
          detachedReason: decision.reason,
        },
        origin: RevisionOrigin.DETACH,
      };
    case OverrideMove.RELOCATE:
      return {
        override: { ...override, headSeq, address: decision.to, anchor: decision.anchor },
        origin: RevisionOrigin.RELOCATE,
      };
    case OverrideMove.REATTACH:
      return {
        override: {
          ...override,
          headSeq,
          address: decision.to,
          anchor: decision.anchor,
          state: OverrideState.ACTIVE,
          detachedAt: null,
          detachedReason: null,
        },
        origin: RevisionOrigin.REATTACH,
      };
  }
}

function settleText(
  override: StoredOverride,
  { page, staleText, now }: { page: TextEditor; staleText: string | null; now: Date },
): { override: StoredOverride; isNoteworthy: boolean } {
  const { state, value } = override;
  if (state !== OverrideState.ACTIVE || value === null) return { override, isNoteworthy: false };
  const incoming = page.read(override)?.text ?? null;
  const { sourceValue, isNoteworthy } = readSourceText(
    { ...override, value },
    incoming === staleText ? null : incoming,
  );
  page.write(override, value);
  return {
    override: {
      ...override,
      sourceValue,
      sourceChangedAt: isNoteworthy ? now : override.sourceChangedAt,
    },
    isNoteworthy,
  };
}

export function toMoveRevision(
  override: StoredOverride,
  origin: RevisionOriginType,
): OverrideRevision {
  return {
    overrideId: override.id,
    mediaItemId: override.mediaItemId,
    field: override.field,
    address: override.address,
    seq: override.headSeq,
    valueBefore: override.value,
    beforeOrigin: override.value === null ? ValueOrigin.SOURCE : ValueOrigin.OVERRIDE,
    valueAfter: override.value,
    sourceValue: override.sourceValue,
    origin,
    actorId: null,
    fixId: null,
    reason: null,
    restoresBeforeSeq: null,
  };
}

interface TextEditor {
  texts: CatalogTexts;
  read(place: TextPlace): CatalogText | undefined;
  write(place: TextPlace, text: string | null): void;
  listWritten(): CatalogText[];
}

function editTexts(source: CatalogTexts): TextEditor {
  const texts = indexCatalogTexts(source.values());
  return {
    texts,
    read: (place) => texts.get(toPlaceKey(place)),
    write: ({ field, address }, text): void => {
      const key = toPlaceKey({ field, address });
      if (texts.has(key)) texts.set(key, { field, address, text });
    },
    listWritten: () =>
      Array.from(texts.values()).filter(
        (written) => written.text !== source.get(toPlaceKey(written))?.text,
      ),
  };
}
