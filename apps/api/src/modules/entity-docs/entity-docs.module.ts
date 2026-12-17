import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import entityDocsConfig from '@/config/entity-docs.config';

import { EntityDocsEvictionService } from './application/services/entity-docs-eviction.service';
import { DOCUMENT_STORE } from './domain/ports/document-store.port';
import { PostgresDocumentStore } from './infrastructure/adapters/postgres-document-store.adapter';

@Module({
  imports: [ConfigModule.forFeature(entityDocsConfig)],
  providers: [
    { provide: DOCUMENT_STORE, useClass: PostgresDocumentStore },
    EntityDocsEvictionService,
  ],
  exports: [DOCUMENT_STORE, EntityDocsEvictionService],
})
export class EntityDocsModule {}
