import { ApiProperty } from '@nestjs/swagger';

import { ActiveRewatchDto } from './active-rewatch.dto';

/**
 * Season progress information.
 */
export class SeasonProgressDto {
  @ApiProperty({ example: 1, description: 'Season number' })
  seasonNumber!: number;

  @ApiProperty({ example: 5, description: 'Number of watched episodes' })
  watchedCount!: number;

  @ApiProperty({ example: 8, description: 'Total episodes in season' })
  totalCount!: number;

  @ApiProperty({
    example: ['uuid-1', 'uuid-2'],
    description: 'IDs of watched episodes',
    type: [String],
  })
  watchedEpisodeIds!: string[];
}

export class ShowRewatchDto extends ActiveRewatchDto {
  @ApiProperty({
    type: [String],
    description:
      'Aired episodes that are not part of the rewatch: they came out after it began and count as a first watch',
  })
  newEpisodeIds!: string[];
}

/**
 * Show progress response.
 */
export class ShowProgressDto {
  @ApiProperty({ example: 'uuid-show-id', description: 'Show ID' })
  showId!: string;

  @ApiProperty({
    type: [SeasonProgressDto],
    description: 'Progress per season; of the rewatch while the show is being watched again',
  })
  seasons!: SeasonProgressDto[];

  @ApiProperty({
    type: ShowRewatchDto,
    nullable: true,
    description: 'The rewatch that is going on, null when there is none',
  })
  rewatch!: ShowRewatchDto | null;
}
