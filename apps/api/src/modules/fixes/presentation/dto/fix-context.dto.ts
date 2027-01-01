import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { ImageDto } from '@/common/dtos';
import {
  FixField,
  type FactFixField,
  type PictureFixField,
  type TextFixField,
} from '@/modules/fixes/domain/constants/fix.constants';
import {
  FACT_FIELDS,
  PICTURE_FIELDS,
  TEXT_FIELDS,
} from '@/modules/fixes/domain/policies/fix-field.registry';

export const FIX_FIELD_VALUES = Object.values(FixField);
export const MAX_SHOWN_TEXT_LENGTH = 10_000;

const MAX_EPISODE_NUMBER = 100_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const hasEpisode = ({ seasonNumber, episodeNumber }: FixPlaceQueryDto): boolean =>
  seasonNumber !== undefined || episodeNumber !== undefined;

export class FixPlaceQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  mediaItemId!: string;

  @ApiPropertyOptional({ description: 'Both numbers for an episode, none for the title itself' })
  @ValidateIf(hasEpisode)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_EPISODE_NUMBER)
  seasonNumber?: number;

  @ApiPropertyOptional()
  @ValidateIf(hasEpisode)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_EPISODE_NUMBER)
  episodeNumber?: number;
}

export class EpisodeAnchorDto {
  @ApiProperty({ type: String, nullable: true, maxLength: MAX_SHOWN_TEXT_LENGTH })
  @ValidateIf(({ originalTitle }: EpisodeAnchorDto) => originalTitle !== null)
  @IsString()
  @MaxLength(MAX_SHOWN_TEXT_LENGTH)
  originalTitle!: string | null;

  @ApiProperty()
  @IsDefined()
  @IsBoolean()
  titleIsUnique!: boolean;

  @ApiProperty({ type: String, nullable: true, example: '2026-01-04' })
  @ValidateIf(({ airDay }: EpisodeAnchorDto) => airDay !== null)
  @Matches(DAY)
  airDay!: string | null;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MAX_EPISODE_NUMBER)
  seasonSize!: number;
}

export class TextAuthorDto {
  @ApiProperty({ type: String, nullable: true, description: 'null when the account is gone' })
  username!: string | null;

  @ApiProperty()
  changedAt!: Date;
}

export class FixableTextDto {
  @ApiProperty({ enum: Object.keys(TEXT_FIELDS), enumName: 'TextFixField' })
  field!: TextFixField;

  @ApiProperty({ type: String, nullable: true, description: 'What the site shows now' })
  text!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'What the source says; equal to text while there is no text of ours',
  })
  sourceText!: string | null;

  @ApiProperty({ description: 'The site shows our text instead of the source one' })
  isOurs!: boolean;

  @ApiProperty({
    description: 'An empty value returns the text of the source. Only our own text can be removed',
  })
  canClear!: boolean;

  @ApiProperty({ description: 'In characters, at least as long as the text shown now' })
  maxLength!: number;

  @ApiProperty({ type: TextAuthorDto, nullable: true, description: 'Who made our text' })
  changedBy!: TextAuthorDto | null;
}

export class FixablePictureDto {
  @ApiProperty({ enum: Object.keys(PICTURE_FIELDS), enumName: 'PictureFixField' })
  field!: PictureFixField;

  @ApiProperty({ type: String, nullable: true, description: 'Send it back as seen with the fix' })
  path!: string | null;

  @ApiProperty({ type: ImageDto, nullable: true, description: 'What the site shows now' })
  image!: ImageDto | null;

  @ApiProperty({ description: 'The site shows our picture instead of the source one' })
  isOurs!: boolean;

  @ApiProperty({ type: TextAuthorDto, nullable: true, description: 'Who chose our picture' })
  changedBy!: TextAuthorDto | null;
}

export class FixableFactDto {
  @ApiProperty({ enum: Object.keys(FACT_FIELDS), enumName: 'FactFixField' })
  field!: FactFixField;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2024-03-12',
    description:
      'What the site shows now: a day, a year alone for an old premiere, minutes or an age rating. Send it back as seen',
  })
  value!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'What the source says; equal to value while there is no value of ours',
  })
  sourceValue!: string | null;

  @ApiProperty({ description: 'The site shows our value; an empty one returns the source' })
  isOurs!: boolean;

  @ApiProperty({ type: TextAuthorDto, nullable: true, description: 'Who set our value' })
  changedBy!: TextAuthorDto | null;
}

export class FixContextDto {
  @ApiProperty({
    type: EpisodeAnchorDto,
    nullable: true,
    description: 'How the episode is recognized; send it back unchanged with the fix',
  })
  anchor!: EpisodeAnchorDto | null;

  @ApiProperty({ type: [FixableTextDto] })
  texts!: FixableTextDto[];

  @ApiProperty({ type: [FixablePictureDto], description: 'Empty for an episode' })
  pictures!: FixablePictureDto[];

  @ApiProperty({
    type: [FixableFactDto],
    description: 'Release days, runtime and age rating. Empty for an episode',
  })
  facts!: FixableFactDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'PG-13',
    description: 'US age certification, a hint for choosing ours',
  })
  usCertification!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'How many trailers the site shows. null for an episode, which has none',
  })
  trailerCount!: number | null;
}
