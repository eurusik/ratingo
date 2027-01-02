import { type TitleStill } from '@/modules/shared/contracts';

import { type TitleStills } from '../types/title-stills.types';

export const TITLE_STILLS_PREVIEW_SIZE = 12;

interface PageStillPaths {
  hiddenStills: readonly string[] | null;
  backdropPath: string | null;
  mobileBackdropPath: string | null;
}

export function toVisibleStills(
  stills: readonly TitleStill[],
  { hiddenStills, backdropPath, mobileBackdropPath }: PageStillPaths,
): TitleStill[] {
  const leftOut = new Set([...(hiddenStills ?? []), backdropPath, mobileBackdropPath]);
  return stills.filter(({ path }) => !leftOut.has(path));
}

export function toStillsPreview(stills: readonly TitleStill[]): TitleStills | null {
  if (stills.length === 0) return null;
  return { total: stills.length, items: stills.slice(0, TITLE_STILLS_PREVIEW_SIZE) };
}
