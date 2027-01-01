import { type TitleStill } from '@/modules/shared/contracts';

import { type TitleStills } from '../types/title-stills.types';

export const TITLE_STILLS_SCHEMA_VERSION = 1;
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

export function readStillsDocument(schemaVersion: number, body: unknown): TitleStill[] | null {
  if (schemaVersion !== TITLE_STILLS_SCHEMA_VERSION || !Array.isArray(body)) return null;
  return body.every(isTitleStill) ? body : null;
}

function isTitleStill(value: unknown): value is TitleStill {
  if (typeof value !== 'object' || value === null) return false;
  const { path, width, height } = value as Partial<TitleStill>;
  return typeof path === 'string' && typeof width === 'number' && typeof height === 'number';
}
