import { FixFlag, type FixFlagType } from '../constants/fix.constants';
import type { OpenEpisodeFix } from '../entities/anchored-row.entity';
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

export const OpenFixMove = { KEEP: 'keep', RETARGET: 'retarget', FLAG: 'flag' } as const;

export type OpenFixDecision =
  | { move: typeof OpenFixMove.KEEP; id: string; anchor: EpisodeAnchor }
  | { move: typeof OpenFixMove.RETARGET; id: string; to: EpisodeAddress; anchor: EpisodeAnchor }
  | { move: typeof OpenFixMove.FLAG; id: string; flag: FixFlagType };

interface CheckedFix extends AnchorCheck {
  fix: OpenEpisodeFix;
}

export function planOpenFixRelocation(
  fixes: readonly OpenEpisodeFix[],
  listing: EpisodeListing,
): OpenFixDecision[] {
  const checked = fixes.map((fix) => ({
    fix,
    ...checkAnchor(fix.anchor, fix.address, listing),
  }));
  const blocked = findBlocked(checked);
  return checked.map((row) => decide(row, blocked, listing));
}

function decide(
  row: CheckedFix,
  blocked: ReadonlySet<CheckedFix>,
  { episodes }: EpisodeListing,
): OpenFixDecision {
  const { fix, foundAt, verdict } = row;
  const { id, anchor, address } = fix;
  if (isStillHere(verdict)) {
    return {
      move: OpenFixMove.KEEP,
      id,
      anchor: refreshAnchorInPlace({ anchor, address, verdict }, episodes),
    };
  }
  if (foundAt === null) return { move: OpenFixMove.FLAG, id, flag: FixFlag.TARGET_GONE };
  if (blocked.has(row)) return { move: OpenFixMove.FLAG, id, flag: FixFlag.TARGET_CHANGED };

  const to = toEpisodeAddress(foundAt);
  return { move: OpenFixMove.RETARGET, id, to, anchor: refreshAnchor(anchor, to, episodes) };
}

function findBlocked(rows: readonly CheckedFix[]): Set<CheckedFix> {
  const blocked = new Set<CheckedFix>();
  let blockedBefore: number;
  do {
    blockedBefore = blocked.size;
    const occupants = countOccupants(rows, blocked);
    for (const row of rows) {
      if (isMoving(row, blocked) && hasRival(row, occupants)) blocked.add(row);
    }
  } while (blocked.size > blockedBefore);
  return blocked;
}

function countOccupants(
  rows: readonly CheckedFix[],
  blocked: ReadonlySet<CheckedFix>,
): Map<string, number> {
  const occupants = new Map<string, number>();
  for (const row of rows) {
    const key = toSlotKey(row, isMoving(row, blocked));
    occupants.set(key, (occupants.get(key) ?? 0) + 1);
  }
  return occupants;
}

function hasRival(row: CheckedFix, occupants: ReadonlyMap<string, number>): boolean {
  return row.fix.authorId !== null && (occupants.get(toSlotKey(row, true)) ?? 0) > 1;
}

function isMoving(row: CheckedFix, blocked: ReadonlySet<CheckedFix>): boolean {
  return !isStillHere(row.verdict) && row.foundAt !== null && !blocked.has(row);
}

function toSlotKey({ fix, foundAt }: CheckedFix, isMovingAway: boolean): string {
  const address = isMovingAway && foundAt !== null ? foundAt : fix.address;
  return `${fix.authorId}:${fix.field}:${toAddressKey(address)}`;
}
