import { ApiProperty } from '@nestjs/swagger';

import { IsUUID } from 'class-validator';

import { MediaType } from '@/common/enums/media-type.enum';

export class KnownPeopleParamsDto {
  @ApiProperty({ format: 'uuid', description: 'Media item id of the title' })
  @IsUUID()
  mediaItemId: string;
}

export class KnownTitleDto {
  @ApiProperty({ enum: MediaType })
  type: MediaType;

  @ApiProperty({ example: 'dyuna' })
  slug: string;

  @ApiProperty({ example: 'Дюна' })
  title: string;

  @ApiProperty({ example: '/d5NXSklXo0qyIYkgV94XAgMIckC.jpg', description: 'TMDB poster path' })
  posterPath: string;
}

export class KnownPersonDto {
  @ApiProperty({ example: 1190668 })
  tmdbId: number;

  @ApiProperty({ description: 'The person is in the cast of this title' })
  inCast: boolean;

  @ApiProperty({ description: 'The person is in the crew of this title' })
  inCrew: boolean;

  @ApiProperty({
    type: [KnownTitleDto],
    description: 'One or two titles from the library, most recent first',
  })
  titles: KnownTitleDto[];
}

export class KnownPeopleResponseDto {
  @ApiProperty({ type: [KnownPersonDto] })
  people: KnownPersonDto[];
}
