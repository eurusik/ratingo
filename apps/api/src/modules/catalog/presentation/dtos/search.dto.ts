import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { ImageDto } from '@/common/dtos/image.dto';
import { MediaType } from '@/common/enums/media-type.enum';

export class SearchItemDto {
  @ApiProperty({ enum: ['local', 'tmdb'] })
  source: 'local' | 'tmdb';

  @ApiProperty({ enum: MediaType })
  type: MediaType;

  @ApiProperty({ required: false })
  id?: string;

  @ApiProperty({ required: false })
  mediaItemId?: string;

  @ApiProperty({ required: false })
  slug?: string;

  @ApiProperty()
  tmdbId: number;

  @ApiProperty()
  title: string;

  @ApiProperty({ type: String, required: false, nullable: true })
  originalTitle?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    description: 'English TMDB title, local results only',
  })
  englishTitle?: string | null;

  @ApiProperty({ type: Number, required: false, nullable: true })
  year?: number | null;

  @ApiProperty({ type: ImageDto, required: false, nullable: true })
  poster?: ImageDto | null;

  @ApiProperty({ example: 8.5 })
  rating: number;

  @ApiProperty({
    example: false,
    description: 'If true, this item exists in local DB',
  })
  isImported: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Alternative title that matched the search query',
  })
  matchedAlternativeTitle?: string | null;
}

export class SearchResponseDto {
  @ApiProperty()
  query: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Set only when the results were found by this text instead of the query; show it to the user. Null when they match the query itself',
  })
  searchedAs: string | null;

  @ApiProperty({
    type: [SearchItemDto],
    description: 'Catalog and TMDB titles ranked as one list, the best match first',
  })
  results: SearchItemDto[];

  @ApiProperty({
    type: [SearchItemDto],
    deprecated: true,
    description: 'Catalog titles from results, in the same order. Use results',
  })
  local: SearchItemDto[];

  @ApiProperty({
    type: [SearchItemDto],
    deprecated: true,
    description: 'TMDB titles from results, in the same order. Use results',
  })
  tmdb: SearchItemDto[];
}
