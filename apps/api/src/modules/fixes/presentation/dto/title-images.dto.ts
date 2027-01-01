import { ApiProperty } from '@nestjs/swagger';

import { IsIn } from 'class-validator';

import { ImageDto } from '@/common/dtos';
import { ImageKind, type ImageKindType } from '@/modules/fixes/domain/constants/image.constants';

const IMAGE_KIND_VALUES = Object.values(ImageKind);

export class TitleImagesQueryDto {
  @ApiProperty({ enum: IMAGE_KIND_VALUES, enumName: 'ImageKind' })
  @IsIn(IMAGE_KIND_VALUES)
  kind!: ImageKindType;
}

export class TitleImageDto {
  @ApiProperty({ description: 'Send it as value of the fix' })
  path!: string;

  @ApiProperty({ type: ImageDto })
  image!: ImageDto;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'uk',
    description:
      'ISO 639-1, zxx for a picture without words, und for another language, null when nobody has named it',
  })
  language!: string | null;

  @ApiProperty()
  width!: number;

  @ApiProperty()
  height!: number;
}

export class TitleImagesDto {
  @ApiProperty({ type: String, nullable: true, description: 'Path of what the site shows now' })
  current!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Path of the separate backdrop for phones. null for a poster or when phones show the same one',
  })
  currentMobile!: string | null;

  @ApiProperty({
    type: [TitleImageDto],
    description: 'Pictures that moderators uploaded for this title, newest first',
  })
  own!: TitleImageDto[];

  @ApiProperty({
    type: [TitleImageDto],
    description:
      'Pictures of TMDB: the site language first, then the original one, without words, the rest',
  })
  tmdb!: TitleImageDto[];

  @ApiProperty({ description: 'TMDB did not answer, so its list is empty' })
  hasTmdbFailed!: boolean;

  @ApiProperty({ description: 'This server can take a picture from the person' })
  canUpload!: boolean;

  @ApiProperty({ type: String, nullable: true, example: 'en' })
  originalLanguage!: string | null;

  @ApiProperty({ type: [String], description: 'Languages that this server does not accept' })
  blockedLanguages!: string[];
}

export class UploadedImageDto {
  @ApiProperty({ description: 'Send it as value of the fix, together with the language' })
  path!: string;

  @ApiProperty({ type: ImageDto })
  image!: ImageDto;

  @ApiProperty()
  width!: number;

  @ApiProperty()
  height!: number;

  @ApiProperty({ description: 'The edges were cut to fit the shape' })
  wasCropped!: boolean;
}
