import { ApiProperty } from '@nestjs/swagger';

import { ImageDto } from '@/common/dtos/image.dto';
import { OffsetPaginationMetaDto } from '@/common/dtos/pagination.dto';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  BIOGRAPHY_SOURCE_VALUES,
  type BiographySource,
} from '@/modules/people/domain/constants/biography.constants';
import {
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';

export class PersonMediaStatsDto {
  @ApiProperty({
    type: Number,
    example: 88.5,
    nullable: true,
    description: 'Ratingo quality score (0-100); null when not calculated yet',
  })
  qualityScore: number | null;
}

export class PersonExternalRatingsDto {
  @ApiProperty({
    type: Number,
    example: 8.8,
    nullable: true,
    description: 'IMDb rating (0-10); null when unknown, never 0',
  })
  imdb: number | null;

  @ApiProperty({
    type: Number,
    example: 79,
    nullable: true,
    description: 'Rotten Tomatoes critics score (Tomatometer, 0-100); null when unknown, never 0',
  })
  rottenTomatoes: number | null;
}

export class PersonLinkedMediaDto {
  @ApiProperty({ format: 'uuid', description: 'Catalog media item id' })
  id: string;

  @ApiProperty({ example: 'fight-club' })
  slug: string;

  @ApiProperty({ type: PersonMediaStatsDto })
  stats: PersonMediaStatsDto;

  @ApiProperty({ type: PersonExternalRatingsDto })
  externalRatings: PersonExternalRatingsDto;
}

export class PersonCreditDto {
  @ApiProperty({ enum: MediaType, enumName: 'PersonCreditMediaType' })
  mediaType: MediaType;

  @ApiProperty({ example: 550, description: 'TMDB id of the title' })
  tmdbId: number;

  @ApiProperty({ example: 'Бійцівський клуб' })
  title: string;

  @ApiProperty({ type: String, example: 'Fight Club', nullable: true })
  originalTitle: string | null;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster: ImageDto | null;

  @ApiProperty({
    type: String,
    format: 'date',
    example: '1999-10-15',
    nullable: true,
    description: 'Null when TMDB has no date yet (show as TBA)',
  })
  releaseDate: string | null;

  @ApiProperty({
    enum: CREDIT_GROUP_VALUES,
    enumName: 'PersonCreditGroup',
    isArray: true,
    example: ['acting'],
  })
  creditGroups: CreditGroup[];

  @ApiProperty({ type: [String], example: ['Director'] })
  jobs: string[];

  @ApiProperty({ type: String, example: 'Tyler Durden', nullable: true })
  character: string | null;

  @ApiProperty({ type: Number, example: 12, nullable: true })
  episodeCount: number | null;

  @ApiProperty({
    enum: CREDIT_GROUP_VALUES,
    enumName: 'PersonCreditGroup',
    isArray: true,
    example: ['acting'],
    description:
      'Roles that are a guest TV part here (fewer than 2 episodes, never creator); they do not count in progress',
  })
  episodicGroups: CreditGroup[];

  @ApiProperty({ type: Number, example: 28000, nullable: true })
  voteCount: number | null;

  @ApiProperty({ type: Number, example: 8.4, nullable: true })
  voteAverage: number | null;

  @ApiProperty({
    description: 'Future-dated, or undated and not part of the first synced filmography',
  })
  isUpcoming: boolean;

  @ApiProperty({
    type: String,
    example: 'Released',
    nullable: true,
    description: 'Status of the catalog title; null when the title is not in the catalog',
  })
  status: string | null;

  @ApiProperty({ type: PersonLinkedMediaDto, nullable: true })
  media: PersonLinkedMediaDto | null;
}

export class PersonGroupSummaryDto {
  @ApiProperty({ enum: CREDIT_GROUP_VALUES, enumName: 'PersonCreditGroup' })
  group: CreditGroup;

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 30 })
  movies: number;

  @ApiProperty({ example: 12 })
  shows: number;

  @ApiProperty({ example: 2 })
  upcoming: number;
}

export class PersonProfileDto {
  @ApiProperty({ example: 287 })
  tmdbId: number;

  @ApiProperty({ example: 'brad-pitt', description: 'Derived from the name' })
  slug: string;

  @ApiProperty({ example: 'Brad Pitt' })
  name: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  profile: ImageDto | null;

  @ApiProperty({ type: String, nullable: true })
  biography: string | null;

  @ApiProperty({
    type: String,
    example: 'uk',
    nullable: true,
    description: 'Language of the biography text; null when there is no biography',
  })
  biographyLanguage: string | null;

  @ApiProperty({
    enum: BIOGRAPHY_SOURCE_VALUES,
    enumName: 'PersonBiographySource',
    nullable: true,
    example: 'wikipedia',
    description:
      'Where the biography text comes from; wikipedia text is CC BY-SA and must be shown with attribution and a link to biographySourceUrl. Null when there is no biography',
  })
  biographySource: BiographySource | null;

  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    example:
      'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81_%D0%91%D1%80%D0%BE%D1%81%D0%BD%D0%B0%D0%BD',
    description: 'Article the biography was taken from; set only when biographySource is wikipedia',
  })
  biographySourceUrl: string | null;

  @ApiProperty({ type: String, format: 'date', example: '1963-12-18', nullable: true })
  birthday: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  deathday: string | null;

  @ApiProperty({ type: String, example: 'Shawnee, Oklahoma, USA', nullable: true })
  placeOfBirth: string | null;

  @ApiProperty({ type: String, example: 'Acting', nullable: true })
  knownForDepartment: string | null;

  @ApiProperty({
    description:
      'True while the person details were never synced from TMDB; the page is then incomplete and should not be indexed',
  })
  isStub: boolean;
}

export class PersonPageResponseDto extends PersonProfileDto {
  @ApiProperty({ type: [PersonCreditDto], description: 'At most 6, soonest first, TBA last' })
  comingUp: PersonCreditDto[];

  @ApiProperty({ type: [PersonCreditDto], description: 'At most 12, by known-for rank' })
  knownFor: PersonCreditDto[];

  @ApiProperty({ type: [PersonGroupSummaryDto], description: 'Only groups that have credits' })
  groups: PersonGroupSummaryDto[];

  @ApiProperty({
    enum: CREDIT_GROUP_VALUES,
    enumName: 'PersonCreditGroup',
    nullable: true,
    description: 'Group of the credits below; null when the person has no credits',
  })
  defaultGroup: CreditGroup | null;

  @ApiProperty({ type: [PersonCreditDto], description: 'First 24 credits of the default group' })
  credits: PersonCreditDto[];

  @ApiProperty()
  hasMore: boolean;
}

export class PersonCreditsResponseDto {
  @ApiProperty({
    enum: CREDIT_GROUP_VALUES,
    enumName: 'PersonCreditGroup',
    nullable: true,
    description: 'Group that was applied; null when none was requested and there are no credits',
  })
  group: CreditGroup | null;

  @ApiProperty({ type: [PersonCreditDto] })
  data: PersonCreditDto[];

  @ApiProperty({ type: OffsetPaginationMetaDto })
  meta: OffsetPaginationMetaDto;
}
