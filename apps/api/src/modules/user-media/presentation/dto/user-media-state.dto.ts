import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { type ImageDto } from '@/common/dtos/image.dto';
import { type CardMetaDto } from '@/modules/shared/cards';
import { type UserMediaState } from '@/modules/user-media/domain/entities/user-media-state.entity';

import { ActiveRewatchDto } from './active-rewatch.dto';

export class UserMediaStateDto implements UserMediaState {
  @ApiProperty({ example: '5f7c9b2c-1d2e-4f3a-9c4b-8a7d6e5f4c3b' })
  id!: string;

  @ApiProperty({ example: '6bd54e62-bac3-49dd-a0d4-05efd7761700' })
  userId!: string;

  @ApiProperty({ example: 'c1f2c3d4-e5f6-7890-abcd-1234567890ab' })
  mediaItemId!: string;

  @ApiProperty({
    example: 'watching',
    enum: ['watching', 'completed', 'planned', 'dropped', 'paused', 'caught_up'],
  })
  state!: 'watching' | 'completed' | 'planned' | 'dropped' | 'paused' | 'caught_up';

  @ApiProperty({ type: Number, example: 85, nullable: true, description: '0-100 rating' })
  rating!: number | null;

  @ApiProperty({
    example: { seasons: { '1': 3 } },
    nullable: true,
    description: 'Arbitrary progress payload (JSON)',
  })
  progress!: Record<string, unknown> | null;

  @ApiProperty({ type: String, example: 'Must watch this weekend', nullable: true })
  notes!: string | null;

  @ApiProperty({
    example: false,
    description:
      'True when the state was set automatically (rating-only entry, first episode mark) rather than chosen by the user',
  })
  stateImplied!: boolean;

  @ApiProperty({ example: '2025-12-11T12:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2025-12-11T12:00:00.000Z' })
  updatedAt!: Date;

  @ApiProperty({
    nullable: true,
    description: 'Lightweight media summary to avoid extra catalog calls',
    example: {
      id: '0a8085e4-a128-42b4-a64f-e6692c112ee6',
      type: 'show',
      title: 'Stranger Things',
      slug: 'dyvni-dyva',
      poster: {
        small: 'https://image.tmdb.org/t/p/w342/poster.jpg',
        medium: 'https://image.tmdb.org/t/p/w500/poster.jpg',
        large: 'https://image.tmdb.org/t/p/w780/poster.jpg',
        original: 'https://image.tmdb.org/t/p/original/poster.jpg',
      },
    },
  })
  mediaSummary?: {
    id: string;
    type: 'movie' | 'show';
    title: string;
    slug: string;
    poster: ImageDto | null;
    card?: CardMetaDto;
  };

  @ApiPropertyOptional({
    type: ActiveRewatchDto,
    nullable: true,
    description: 'The rewatch of the show that is going on, null when there is none',
  })
  rewatch?: ActiveRewatchDto | null;
}
