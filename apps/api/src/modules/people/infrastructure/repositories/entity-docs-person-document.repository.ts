import { Inject, Injectable } from '@nestjs/common';

import {
  DOCUMENT_STORE,
  ENTITY_DOC_KIND,
  ENTITY_DOC_WRITE_OUTCOME,
  type EntityDocKey,
  type EntityDocToStore,
  type IDocumentStore,
} from '@/modules/entity-docs/public';
import {
  PERSON_DOCUMENT_SAVE,
  PERSON_DOCUMENT_SCHEMA_VERSION,
  type PersonDocumentSave,
} from '@/modules/people/domain/constants/person-document.constants';
import {
  type PersonDocumentsSaved,
  type PersonDocumentToSave,
  type StoredPersonDocument,
} from '@/modules/people/domain/entities/person-document';
import { readPersonDocument } from '@/modules/people/domain/policies/person-document.reader';
import { type IPersonDocumentRepository } from '@/modules/people/domain/repositories/person-document.repository.interface';

const keyOf = (tmdbId: number): EntityDocKey => ({ kind: ENTITY_DOC_KIND.PERSON, tmdbId });

const toEntityDoc = ({ tmdbId, document, fetchedAt }: PersonDocumentToSave): EntityDocToStore => ({
  key: keyOf(tmdbId),
  schemaVersion: PERSON_DOCUMENT_SCHEMA_VERSION,
  body: document,
  fetchedAt,
});

const SAVE_BY_WRITE_OUTCOME = {
  [ENTITY_DOC_WRITE_OUTCOME.WRITTEN]: PERSON_DOCUMENT_SAVE.SAVED,
  [ENTITY_DOC_WRITE_OUTCOME.NOT_CHANGED]: PERSON_DOCUMENT_SAVE.UNCHANGED,
  [ENTITY_DOC_WRITE_OUTCOME.TOO_LARGE]: PERSON_DOCUMENT_SAVE.TOO_LARGE,
} as const;

@Injectable()
export class EntityDocsPersonDocumentRepository implements IPersonDocumentRepository {
  constructor(@Inject(DOCUMENT_STORE) private readonly store: IDocumentStore) {}

  async find(tmdbId: number): Promise<StoredPersonDocument | null> {
    const stored = await this.store.get(keyOf(tmdbId));
    if (stored === null) {
      return null;
    }
    const document = readPersonDocument(stored.schemaVersion, stored.body);
    return document === null ? null : { tmdbId, document, fetchedAt: stored.fetchedAt };
  }

  async save(document: PersonDocumentToSave): Promise<PersonDocumentSave> {
    return SAVE_BY_WRITE_OUTCOME[await this.store.put(toEntityDoc(document))];
  }

  async saveMissing(documents: readonly PersonDocumentToSave[]): Promise<PersonDocumentsSaved> {
    const { written, tooLarge } = await this.store.insertMissing(documents.map(toEntityDoc));
    return { saved: written, tooLarge: tooLarge.map((key) => key.tmdbId) };
  }

  markSeen(tmdbId: number, seenAt: Date): Promise<void> {
    return this.store.markSeen([keyOf(tmdbId)], seenAt);
  }

  delete(tmdbId: number): Promise<void> {
    return this.store.delete(keyOf(tmdbId));
  }
}
