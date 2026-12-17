import { type PersonDocumentSave } from '../constants/person-document.constants';
import {
  type PersonDocumentsSaved,
  type PersonDocumentToSave,
  type StoredPersonDocument,
} from '../entities/person-document';

export interface IPersonDocumentRepository {
  find(tmdbId: number): Promise<StoredPersonDocument | null>;
  save(document: PersonDocumentToSave): Promise<PersonDocumentSave>;
  saveMissing(documents: readonly PersonDocumentToSave[]): Promise<PersonDocumentsSaved>;
  markSeen(tmdbId: number, seenAt: Date): Promise<void>;
  delete(tmdbId: number): Promise<void>;
}

export const PERSON_DOCUMENT_REPOSITORY = Symbol('PERSON_DOCUMENT_REPOSITORY');
