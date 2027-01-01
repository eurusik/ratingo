import { type TitleStill } from '@/modules/shared/contracts';

import { type TitleStills } from '../types/title-stills.types';

export const TITLE_STILLS_PREVIEW_SIZE = 12;

export function withoutHiddenStills(
  stills: readonly TitleStill[],
  hiddenPaths: readonly string[] | null,
): TitleStill[] {
  const hidden = new Set(hiddenPaths);
  return stills.filter(({ path }) => !hidden.has(path));
}

export function toStillsPreview(stills: readonly TitleStill[]): TitleStills | null {
  if (stills.length === 0) return null;
  return { total: stills.length, items: stills.slice(0, TITLE_STILLS_PREVIEW_SIZE) };
}
