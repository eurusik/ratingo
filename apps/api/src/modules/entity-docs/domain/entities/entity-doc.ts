import { type EntityDocKind } from '../constants/entity-doc.constants';

export interface EntityDocKey {
  kind: EntityDocKind;
  tmdbId: number;
}

export interface EntityDocToStore {
  key: EntityDocKey;
  schemaVersion: number;
  body: unknown;
  fetchedAt: Date;
}

export interface StoredEntityDoc {
  key: EntityDocKey;
  schemaVersion: number;
  body: unknown;
  fetchedAt: Date;
  lastSeenAt: Date | null;
}

export interface EntityDocsEviction {
  evictedDocs: number;
  evictedBytes: number;
  remainingBytes: number;
}

export interface EntityDocsWrite {
  written: number;
  tooLarge: EntityDocKey[];
}
