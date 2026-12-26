import { Controller, Get, UseFilters } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CatalogSitemapService } from '@/modules/catalog/application/services/catalog-sitemap.service';
import { type SitemapItem } from '@/modules/catalog/domain/repositories/sitemap.repository.interface';

import { type SitemapItemDto, SitemapResponseDto } from '../dtos/sitemap-item.dto';
import { CatalogDomainExceptionFilter } from '../filters';

const toSitemapItemDto = ({ slug, updatedAt }: SitemapItem): SitemapItemDto => ({
  slug,
  updatedAt: updatedAt.toISOString(),
});

/**
 * Public sitemap endpoints for movies and shows.
 * No authentication required — consumed by the Next.js sitemap.ts generator.
 */
@ApiTags('Public: Catalog')
@UseFilters(CatalogDomainExceptionFilter)
@Controller('catalog/sitemap')
export class CatalogSitemapController {
  constructor(private readonly sitemapService: CatalogSitemapService) {}

  @Get('movies')
  @ApiOperation({
    summary: 'Movie sitemap data',
    description:
      'Returns slug and updatedAt for released movies that have an overview, a Cyrillic title, enough votes or a recent release date. Intended for sitemap generation.',
  })
  @ApiOkResponse({ type: SitemapResponseDto })
  async getMovieSitemap(): Promise<SitemapResponseDto> {
    const items = await this.sitemapService.getMovieSitemapItems();
    return { items: items.map(toSitemapItemDto) };
  }

  @Get('shows')
  @ApiOperation({
    summary: 'Show sitemap data',
    description:
      'Returns slug and updatedAt for shows that have an overview, a Cyrillic title, enough votes or a recent or upcoming release date. Intended for sitemap generation.',
  })
  @ApiOkResponse({ type: SitemapResponseDto })
  async getShowSitemap(): Promise<SitemapResponseDto> {
    const items = await this.sitemapService.getShowSitemapItems();
    return { items: items.map(toSitemapItemDto) };
  }
}
