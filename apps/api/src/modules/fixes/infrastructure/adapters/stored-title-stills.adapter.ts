import { Inject, Injectable } from '@nestjs/common';

import {
  DOCUMENT_STORE,
  readStillsDocument,
  toTitleStillsKey,
  type IDocumentStore,
} from '@/modules/entity-docs/public';
import type { TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';
import type { ITitleStillsPort } from '@/modules/fixes/domain/ports/title-stills.port';
import type { TitleStill } from '@/modules/shared/contracts';

@Injectable()
export class StoredTitleStillsAdapter implements ITitleStillsPort {
  constructor(
    @Inject(DOCUMENT_STORE)
    private readonly documents: IDocumentStore,
  ) {}

  async listStills(title: TitleIdentity): Promise<TitleStill[]> {
    const document = await this.documents.get(toTitleStillsKey(title));
    return (document && readStillsDocument(document.schemaVersion, document.body)) ?? [];
  }
}
