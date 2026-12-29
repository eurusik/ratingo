import {
  AnchorVerdict,
  DetachReason,
  OverrideState,
  type AnchorVerdictType,
  type DetachReasonType,
} from '../constants/override.constants';
import type { EpisodeOverride } from '../entities/anchored-row.entity';
import {
  toAddressKey,
  toEpisodeAddress,
  type EpisodeAddress,
} from '../entities/episode-address.entity';
import type { EpisodeAnchor, EpisodeListing } from '../entities/episode-anchor.entity';

import {
  checkAnchor,
  isStillHere,
  refreshAnchor,
  refreshAnchorInPlace,
  type AnchorCheck,
} from './episode-anchor.policy';

export const OverrideMove = {
  KEEP: 'keep',
  RELOCATE: 'relocate',
  REATTACH: 'reattach',
  DETACH: 'detach',
  ARCHIVE: 'archive',
} as const;

export type OverrideDecision =
  | { move: typeof OverrideMove.KEEP; id: string; anchor: EpisodeAnchor }
  | {
      move: typeof OverrideMove.RELOCATE;
      id: string;
      to: EpisodeAddress;
      anchor: EpisodeAnchor;
      leavesStaleText: boolean;
    }
  | {
      move: typeof OverrideMove.REATTACH;
      id: string;
      to: EpisodeAddress;
      anchor: EpisodeAnchor;
    }
  | {
      move: typeof OverrideMove.DETACH;
      id: string;
      reason: DetachReasonType;
      leavesStaleText: boolean;
    }
  | { move: typeof OverrideMove.ARCHIVE; id: string; leavesStaleText: boolean };

interface CheckedOverride extends AnchorCheck {
  override: EpisodeOverride;
}

const DETACH_REASONS: Readonly<Record<AnchorVerdictType, DetachReasonType>> = {
  [AnchorVerdict.GONE]: DetachReason.TARGET_GONE,
  [AnchorVerdict.MISMATCH]: DetachReason.ANCHOR_MISMATCH,
  [AnchorVerdict.SUSPECT]: DetachReason.ANCHOR_SUSPECT,
  [AnchorVerdict.MATCH]: DetachReason.ANCHOR_CONFLICT,
  [AnchorVerdict.WEAK_MATCH]: DetachReason.ANCHOR_CONFLICT,
};

export function planOverrideRelocation(
  overrides: readonly EpisodeOverride[],
  listing: EpisodeListing,
): OverrideDecision[] {
  const checked = overrides.map((override) => ({
    override,
    ...checkAnchor(override.anchor, override.address, listing),
  }));
  const active = checked.filter(({ override }) => override.state === OverrideState.ACTIVE);
  const detached = checked.filter(({ override }) => override.state === OverrideState.DETACHED);
  const released = checked.filter(({ override }) => override.state === OverrideState.RELEASED);

  const placedActive = findPlaced(active, new Set());
  const placedDetached = findPlaced(detached, collectPlaces(active));
  const placedReleased = findPlaced(released, collectPlaces([...placedActive, ...placedDetached]));
  const placed = new Set([...placedActive, ...placedDetached, ...placedReleased]);

  return checked.map((row) => (placed.has(row) ? settle(row, listing) : displace(row)));
}

function findPlaced(
  rows: readonly CheckedOverride[],
  takenPlaces: ReadonlySet<string>,
): CheckedOverride[] {
  const claims = new Map<string, number>();
  for (const row of rows) {
    const place = findPlace(row);
    if (place !== null) claims.set(place, (claims.get(place) ?? 0) + 1);
  }
  return rows.filter((row) => {
    const place = findPlace(row);
    if (place === null || takenPlaces.has(place)) return false;
    return staysInPlace(row) || claims.get(place) === 1;
  });
}

function collectPlaces(rows: readonly CheckedOverride[]): Set<string> {
  return new Set(rows.map(findPlace).filter((place) => place !== null));
}

function findPlace(row: CheckedOverride): string | null {
  const address = staysInPlace(row) ? row.override.address : row.foundAt;
  return address && `${row.override.field}:${toAddressKey(address)}`;
}

function staysInPlace({ override, verdict }: CheckedOverride): boolean {
  return override.state !== OverrideState.DETACHED && isStillHere(verdict);
}

function settle(row: CheckedOverride, { episodes }: EpisodeListing): OverrideDecision {
  const { override, foundAt, verdict } = row;
  const { id, anchor, address } = override;
  if (staysInPlace(row) || foundAt === null) {
    return {
      move: OverrideMove.KEEP,
      id,
      anchor: refreshAnchorInPlace({ anchor, address, verdict }, episodes),
    };
  }
  const to = toEpisodeAddress(foundAt);
  const arrival = { id, to, anchor: refreshAnchor(anchor, to, episodes) };
  return override.state === OverrideState.DETACHED
    ? { move: OverrideMove.REATTACH, ...arrival }
    : { move: OverrideMove.RELOCATE, ...arrival, leavesStaleText: leavesStaleText(verdict) };
}

function displace({ override, foundAt, verdict }: CheckedOverride): OverrideDecision {
  const { id, anchor, state } = override;
  switch (state) {
    case OverrideState.DETACHED:
      return { move: OverrideMove.KEEP, id, anchor };
    case OverrideState.RELEASED:
      return { move: OverrideMove.ARCHIVE, id, leavesStaleText: leavesStaleText(verdict) };
    case OverrideState.ACTIVE:
      return {
        move: OverrideMove.DETACH,
        id,
        reason: foundAt === null ? DETACH_REASONS[verdict] : DetachReason.ANCHOR_CONFLICT,
        leavesStaleText: leavesStaleText(verdict),
      };
  }
}

function leavesStaleText(verdict: AnchorVerdictType): boolean {
  return verdict === AnchorVerdict.MISMATCH || verdict === AnchorVerdict.SUSPECT;
}
