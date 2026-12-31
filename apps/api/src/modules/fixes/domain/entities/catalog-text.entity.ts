import type { FixFieldType } from '../constants/fix.constants';

import { toAddressKey, type EpisodeAddress } from './episode-address.entity';

export interface TextPlace {
  field: FixFieldType;
  address: EpisodeAddress | null;
  itemKey?: string;
}

export interface CatalogText extends TextPlace {
  text: string | null;
}

export type CatalogTexts = ReadonlyMap<string, CatalogText>;

export function toPlaceKey({ field, address }: TextPlace): string {
  return address === null ? field : `${field}:${toAddressKey(address)}`;
}

export function indexCatalogTexts(texts: Iterable<CatalogText>): Map<string, CatalogText> {
  return new Map(Array.from(texts, (text) => [toPlaceKey(text), text]));
}
