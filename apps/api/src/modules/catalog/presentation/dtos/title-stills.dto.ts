import { ApiProperty } from '@nestjs/swagger';

export class StillDto {
  @ApiProperty({ example: '/w2uGvCpMtvRqZg6waC1hvLyZoJa.jpg', description: 'TMDB image path' })
  path: string;

  @ApiProperty({ example: 3840 })
  width: number;

  @ApiProperty({ example: 2160 })
  height: number;
}

export class TitleStillsDto {
  @ApiProperty({ example: 46, description: 'How many stills the title shows' })
  total: number;

  @ApiProperty({ type: [StillDto], description: 'Pictures without text, the best rated first' })
  items: StillDto[];
}
