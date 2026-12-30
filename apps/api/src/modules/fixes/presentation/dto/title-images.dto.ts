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
    description: 'ISO 639-1, zxx for a picture without words',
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
    type: [TitleImageDto],
    description:
      'Pictures of TMDB: the site language first, then the original one, without words, the rest',
  })
  tmdb!: TitleImageDto[];

  @ApiProperty({ description: 'TMDB did not answer, so its list is empty' })
  hasTmdbFailed!: boolean;
}
