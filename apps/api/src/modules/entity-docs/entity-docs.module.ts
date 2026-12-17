import { Module } from '@nestjs/common';

import { DOCUMENT_STORE } from './domain/ports/document-store.port';
import { PostgresDocumentStore } from './infrastructure/adapters/postgres-document-store.adapter';

@Module({
  providers: [{ provide: DOCUMENT_STORE, useClass: PostgresDocumentStore }],
  exports: [DOCUMENT_STORE],
})
export class EntityDocsModule {}
