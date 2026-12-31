import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import type { FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';

import { EpisodeAnchorDto, FIX_FIELD_VALUES, MAX_SHOWN_TEXT_LENGTH } from './fix-context.dto';

const MAX_EPISODE_NUMBER = 100_000;
const MAX_LANGUAGE_LENGTH = 3;

export class FixedEpisodeDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MAX_EPISODE_NUMBER)
  seasonNumber!: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MAX_EPISODE_NUMBER)
  episodeNumber!: number;

  @ApiProperty({ type: EpisodeAnchorDto, description: 'anchor from the fix context' })
  @IsObject()
  @ValidateNested()
  @Type(() => EpisodeAnchorDto)
  anchor!: EpisodeAnchorDto;
}

export class DirectChangeDto {
  @ApiProperty({ enum: FIX_FIELD_VALUES, enumName: 'FixField' })
  @IsIn(FIX_FIELD_VALUES)
  field!: FixFieldType;

  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: MAX_SHOWN_TEXT_LENGTH,
    description:
      'text or path from the fix context. When the site shows another one, answer is 409',
  })
  @ValidateIf(({ seen }: DirectChangeDto) => seen !== null)
  @IsString()
  @MaxLength(MAX_SHOWN_TEXT_LENGTH)
  seen!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: MAX_SHOWN_TEXT_LENGTH,
    description:
      'New text, or path of a picture from the images of the title, or null to return what the source has',
  })
  @ValidateIf(({ value }: DirectChangeDto) => value !== null)
  @IsString()
  @MaxLength(MAX_SHOWN_TEXT_LENGTH)
  value!: string | null;

  @ApiPropertyOptional({
    example: 'uk',
    maxLength: MAX_LANGUAGE_LENGTH,
    description:
      'Language of an uploaded picture: ISO 639-1, zxx without words, und for another one. Required for an uploaded picture, ignored for the rest',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_LANGUAGE_LENGTH)
  language?: string;
}

export class DirectFixRequestDto {
  @ApiProperty({ format: 'uuid', description: 'One per form, so a repeated request adds nothing' })
  @IsUUID()
  clientKey!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  mediaItemId!: string;

  @ApiPropertyOptional({ type: FixedEpisodeDto, description: 'Omit to fix the title itself' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => FixedEpisodeDto)
  episode?: FixedEpisodeDto;

  @ApiProperty({ type: [DirectChangeDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(FIX_FIELD_VALUES.length)
  @ArrayUnique(({ field }: DirectChangeDto) => field)
  @ValidateNested({ each: true })
  @Type(() => DirectChangeDto)
  changes!: DirectChangeDto[];
}

export class SavedChangeDto {
  @ApiProperty({ enum: FIX_FIELD_VALUES, enumName: 'FixField' })
  field!: FixFieldType;

  @ApiProperty({ format: 'uuid' })
  revisionId!: string;

  @ApiProperty({ description: 'Number of the change; send it as expectedHeadSeq to revert it' })
  seq!: number;
}

export class DirectFixResponseDto {
  @ApiProperty({ type: [SavedChangeDto], description: 'Empty when nothing has changed' })
  changes!: SavedChangeDto[];
}
