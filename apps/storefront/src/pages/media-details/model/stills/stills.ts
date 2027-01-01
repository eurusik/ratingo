import type { TitleStill, TitleStills } from '@/shared/api';

export type { TitleStill, TitleStills };

export const STILLS_IN_RAIL = 12;

const NO_STILLS: TitleStills = { total: 0, items: [] };

export function toStills(stills: TitleStills | null | undefined): TitleStills {
  return stills ?? NO_STILLS;
}

export function aspectRatioOf({ width, height }: TitleStill): number {
  return width / height;
}

export function indexOfStill(stills: readonly TitleStill[], path: string | undefined): number {
  return Math.max(
    0,
    stills.findIndex((still) => still.path === path),
  );
}
