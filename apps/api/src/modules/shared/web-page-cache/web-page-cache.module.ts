import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import webRevalidationConfig from '@/config/web-revalidation.config';

import { NextRevalidateAdapter } from './next-revalidate.adapter';
import { WEB_PAGE_CACHE_PORT } from './web-page-cache.port';

@Module({
  imports: [ConfigModule.forFeature(webRevalidationConfig)],
  providers: [{ provide: WEB_PAGE_CACHE_PORT, useClass: NextRevalidateAdapter }],
  exports: [WEB_PAGE_CACHE_PORT],
})
export class WebPageCacheModule {}
