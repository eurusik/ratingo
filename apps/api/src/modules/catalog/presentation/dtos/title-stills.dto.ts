import { ApiProperty } from '@nestjs/swagger';

import { StillEpisodeDto } from '@/common/dtos';

export class StillDto {
  @ApiProperty({ example: '/w2uGvCpMtvRqZg6waC1hvLyZoJa.jpg', description: 'TMDB image path' })
  path: string;

  @ApiProperty({
    example: 3840,
    type: Number,
    nullable: true,
    description: 'null: TMDB did not say',
  })
  width: number | null;

  @ApiProperty({ example: 2160, type: Number, nullable: true })
  height: number | null;

  @ApiProperty({
    type: StillEpisodeDto,
    nullable: true,
    description: 'Episode the still is from. null: a movie, or an episode our list does not have',
  })
  episode: StillEpisodeDto | null;
}

export class TitleStillsDto {
  @ApiProperty({ example: 46, description: 'How many stills the title shows' })
  total: number;

  @ApiProperty({
    type: [StillDto],
    description:
      'Episode stills of a show in the order of episodes, pictures without text of a movie',
  })
  items: StillDto[];
}
