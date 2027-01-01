import type { TitleStill, TitleStills } from '@/shared/api';

export type { TitleStill, TitleStills };

const STILLS_IN_RAIL = 12;
const USUAL_RATIO = 16 / 9;

const NO_STILLS: TitleStills = { total: 0, items: [] };

export function toStills(stills: TitleStills | null | undefined): TitleStills {
  return stills ?? NO_STILLS;
}

export function stillsInRail(stills: readonly TitleStill[]): TitleStills {
  return { total: stills.length, items: stills.slice(0, STILLS_IN_RAIL) };
}

export function aspectRatioOf({ width, height }: TitleStill, measured?: number): number {
  return width && height ? width / height : (measured ?? USUAL_RATIO);
}

export function isOnlyStill({ items }: TitleStills): boolean {
  return items.length === 1;
}

export interface ShownStill {
  path: string;
  index: number;
}

export function indexOfStill(stills: readonly TitleStill[], { path, index }: ShownStill): number {
  const found = stills.findIndex((still) => still.path === path);
  return found === -1 ? Math.min(index, stills.length - 1) : found;
}
