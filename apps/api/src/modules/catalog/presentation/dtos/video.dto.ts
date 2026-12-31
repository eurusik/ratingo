import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { VideoSiteEnum, VideoTypeEnum } from '@/common/enums/video.enum';

export class VideoDto {
  @ApiProperty({ example: 'dQw4w9WgXcQ', description: 'YouTube video key' })
  key: string;

  @ApiProperty({ example: 'Dune: Part Two | Official Trailer 3', description: 'Video title' })
  name: string;

  @ApiProperty({ enum: VideoSiteEnum, example: VideoSiteEnum.YOUTUBE })
  site: VideoSiteEnum;

  @ApiProperty({ enum: VideoTypeEnum, example: VideoTypeEnum.TRAILER })
  type: VideoTypeEnum;

  @ApiProperty({ example: true, description: 'Is this an official video' })
  official: boolean;

  @ApiProperty({
    example: 'en',
    description: 'ISO 639-1, zxx for a video without words, und for a language not in the list',
  })
  language: string;

  @ApiPropertyOptional({
    example: 'US',
    description: 'ISO 3166-1 alpha-2; not known for a trailer added by a moderator',
  })
  country?: string;
}
