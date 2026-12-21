import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseIntPipe,
  UseFilters,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { MediaType } from '@/common/enums/media-type.enum';
import { OptionalJwtAuthGuard } from '@/modules/auth/public';
import { CatalogImportService } from '@/modules/catalog/application/services/catalog-import.service';
import { CatalogSearchService } from '@/modules/catalog/application/services/catalog-search.service';
import { TitleResolutionService } from '@/modules/catalog/application/services/title-resolution.service';
import { type ImportResult } from '@/modules/catalog/domain/types/import.types';
import { type TitleResolution } from '@/modules/catalog/domain/types/title-resolution.types';

import { ImportResultDto } from '../dtos/import-result.dto';
import { SearchResponseDto } from '../dtos/search.dto';
import { TitleResolutionDto, TitleResolutionQueryDto } from '../dtos/title-resolution.dto';
import { CatalogDomainExceptionFilter } from '../filters';
import { SearchMapper } from '../mappers/search.mapper';

/**
 * Public catalog search endpoints.
 */
@ApiTags('Public: Catalog')
@UseGuards(OptionalJwtAuthGuard)
@Controller('catalog')
export class CatalogSearchController {
  constructor(
    private readonly catalogSearchService: CatalogSearchService,
    private readonly catalogImportService: CatalogImportService,
    private readonly titleResolutionService: TitleResolutionService,
  ) {}

  /**
   * Searches movies and shows.
   *
   * @param {string} query - Search string
   * @returns {Promise<SearchResponseDto>} Search results
   */
  @Get('search')
  @ApiOperation({ summary: 'Search movies and shows' })
  @ApiQuery({ name: 'query', type: String, required: true })
  @ApiResponse({ status: 200, type: SearchResponseDto })
  async search(@Query('query') query?: string | string[]): Promise<SearchResponseDto> {
    // Repeated `?query=a&query=b` is parsed into an array; use the first value.
    const normalized = (Array.isArray(query) ? query[0] : query) ?? '';
    const result = await this.catalogSearchService.search(normalized);
    return SearchMapper.toResponseDto(result);
  }

  /**
   * Triggers on-demand import of a movie from TMDB.
   * Creates a stub and queues for full sync.
   */
  @Post('import/movie/:tmdbId')
  @ApiOperation({ summary: 'Import a movie from TMDB on-demand' })
  @ApiParam({ name: 'tmdbId', type: Number })
  @ApiResponse({ status: 202, type: ImportResultDto })
  @HttpCode(HttpStatus.ACCEPTED)
  async importMovie(@Param('tmdbId', ParseIntPipe) tmdbId: number): Promise<ImportResult> {
    return this.catalogImportService.importMedia(tmdbId, MediaType.MOVIE);
  }

  /**
   * Triggers on-demand import of a show from TMDB.
   * Creates a stub and queues for full sync.
   */
  @Post('import/show/:tmdbId')
  @ApiOperation({ summary: 'Import a show from TMDB on-demand' })
  @ApiParam({ name: 'tmdbId', type: Number })
  @ApiResponse({ status: 202, type: ImportResultDto })
  @HttpCode(HttpStatus.ACCEPTED)
  async importShow(@Param('tmdbId', ParseIntPipe) tmdbId: number): Promise<ImportResult> {
    return this.catalogImportService.importMedia(tmdbId, MediaType.SHOW);
  }

  /**
   * Gets the status of an import job.
   * Use this to poll for completion after triggering an import.
   */
  @Get('import/status/:jobId')
  @ApiOperation({ summary: 'Get import job status' })
  @ApiParam({ name: 'jobId', type: String, description: 'Job ID returned from import endpoint' })
  @ApiResponse({
    status: 200,
    description: 'Import job status',
    schema: {
      properties: {
        status: { type: 'string', enum: ['queued', 'processing', 'ready', 'failed'] },
        slug: { type: 'string', nullable: true, description: 'Media slug (available when ready)' },
        errorMessage: { type: 'string', nullable: true, description: 'Error message (on failure)' },
      },
    },
  })
  async getImportStatus(@Param('jobId') jobId: string) {
    return this.catalogImportService.getImportJobStatus(jobId);
  }

  @Get('titles/resolve')
  @UseFilters(CatalogDomainExceptionFilter)
  @ApiOperation({
    summary: 'Resolve a title slug that no longer opens: a renamed slug or a title still importing',
  })
  @ApiResponse({ status: 200, type: TitleResolutionDto })
  @ApiResponse({ status: 404, description: 'No title matches the slug' })
  async resolveTitle(@Query() query: TitleResolutionQueryDto): Promise<TitleResolution> {
    return this.titleResolutionService.resolve(query.type, query.slug);
  }
}
