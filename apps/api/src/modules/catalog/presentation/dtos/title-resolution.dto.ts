import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { MediaType } from '@/common/enums/media-type.enum';
import {
  type TitleResolutionStatus,
  TITLE_RESOLUTION_STATUS_VALUES,
} from '@/modules/catalog/domain/types/title-resolution.types';

const MAX_SLUG_LENGTH = 255;

export class TitleResolutionQueryDto {
  @ApiProperty({ enum: MediaType })
  @IsEnum(MediaType)
  type: MediaType;

  @ApiProperty({ example: 'breaking-bad', maxLength: MAX_SLUG_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_SLUG_LENGTH)
  slug: string;
}

export class TitleResolutionDto {
  @ApiProperty({
    enum: TITLE_RESOLUTION_STATUS_VALUES,
    description:
      'ready: open the title at `slug`; pending: the title exists but is still importing',
  })
  status: TitleResolutionStatus;

  @ApiProperty({ description: 'Current slug of the title' })
  slug: string;

  @ApiPropertyOptional({ type: Number, description: 'TMDB id to import a pending title' })
  tmdbId?: number;

  @ApiPropertyOptional({ type: String, description: 'Title of a pending title' })
  title?: string;
}
