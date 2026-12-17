import { type EntityDocWriteOutcome } from '../constants/entity-doc.constants';
import {
  type EntityDocKey,
  type EntityDocsEviction,
  type EntityDocsWrite,
  type EntityDocToStore,
  type StoredEntityDoc,
} from '../entities/entity-doc';

export interface IDocumentStore {
  get(key: EntityDocKey): Promise<StoredEntityDoc | null>;
  getMany(keys: readonly EntityDocKey[]): Promise<StoredEntityDoc[]>;
  put(doc: EntityDocToStore): Promise<EntityDocWriteOutcome>;
  putMany(docs: readonly EntityDocToStore[]): Promise<EntityDocsWrite>;
  insertMissing(docs: readonly EntityDocToStore[]): Promise<EntityDocsWrite>;
  delete(key: EntityDocKey): Promise<void>;
  markSeen(keys: readonly EntityDocKey[], seenAt: Date): Promise<void>;
  evictToBudget(budgetBytes: number): Promise<EntityDocsEviction>;
}

export const DOCUMENT_STORE = Symbol('DOCUMENT_STORE');
