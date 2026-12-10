import { ApiProperty } from '@nestjs/swagger';

export class CreditPersonDto {
  @ApiProperty({ example: 137427 })
  tmdbId: number;

  @ApiProperty({ example: 'deni-vilnev', description: 'Slug of the person page, from name' })
  slug: string;

  @ApiProperty({ example: 'Дені Вільнев', description: 'Name as on the person page' })
  name: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Denis Villeneuve',
    description: 'Name in the original language, for search',
  })
  originalName: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '/lZ7VNvvSb8vPt9Ozs2Uh4Rq3Gac.jpg',
    description: 'TMDB profile image path; the client picks the size',
  })
  profilePath: string | null;

  @ApiProperty({
    example: false,
    description:
      'True while the person page has only the name and photo from title credits; it is noindex until its first visit fills it from TMDB, so links to it should be rel="nofollow"',
  })
  isStub: boolean;
}

export class CastPersonDto extends CreditPersonDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Paul Atreides',
    description: 'Character names from TMDB, several joined with " / "',
  })
  character: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 62,
    description: 'Episodes the person appears in; null for movies',
  })
  episodeCount: number | null;
}

export class CrewJobDto {
  @ApiProperty({
    example: 'director_of_photography',
    description:
      'Stable job code: the TMDB job in snake case (director, screenplay, writer, novel, story, original_music_composer, director_of_photography, editor, production_design, costume_design, casting, producer, executive_producer, creator, and any other TMDB job)',
  })
  code: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 13,
    description: 'Episodes with this job; null for movies',
  })
  episodeCount: number | null;
}

export class CrewPersonDto extends CreditPersonDto {
  @ApiProperty({ type: [CrewJobDto] })
  jobs: CrewJobDto[];
}

export class CrewDepartmentDto {
  @ApiProperty({
    example: 'camera',
    description:
      'Stable department code: the TMDB department in snake case (directing, writing, production, camera, editing, art, costume_and_make_up, sound, visual_effects, lighting, crew)',
  })
  department: string;

  @ApiProperty({ type: [CrewPersonDto] })
  people: CrewPersonDto[];
}

class CreditCountsDto {
  @ApiProperty({ example: 87, description: 'People in the cast' })
  castCount: number;

  @ApiProperty({ example: 312, description: 'People in the crew' })
  crewCount: number;
}

export class MovieCastResponseDto extends CreditCountsDto {
  @ApiProperty({ type: [CastPersonDto], description: 'First ten by billing order' })
  main: CastPersonDto[];

  @ApiProperty({ type: [CastPersonDto], description: 'Everyone else by billing order' })
  other: CastPersonDto[];
}

export class ShowCastResponseDto extends CreditCountsDto {
  @ApiProperty({
    example: false,
    description:
      'True when nobody is in half of the episodes (an anthology), so main is the first eight by billing order',
  })
  mainByBilling: boolean;

  @ApiProperty({
    type: [CastPersonDto],
    description: 'In at least half of the episodes, by billing order',
  })
  main: CastPersonDto[];

  @ApiProperty({
    type: [CastPersonDto],
    description: 'At least five episodes, most episodes first',
  })
  recurring: CastPersonDto[];

  @ApiProperty({ type: [CastPersonDto], description: 'Everyone else, most episodes first' })
  guest: CastPersonDto[];
}

export class CrewResponseDto extends CreditCountsDto {
  @ApiProperty({
    type: [CrewPersonDto],
    description:
      'One row per person with their key jobs in the order creator, director, screenplay, writer, novel, story, original_music_composer, director_of_photography, editor, production_design, costume_design, casting',
  })
  keyPeople: CrewPersonDto[];

  @ApiProperty({
    type: [CrewPersonDto],
    description: 'Producers and executive producers',
  })
  producers: CrewPersonDto[];

  @ApiProperty({
    type: [CrewDepartmentDto],
    description: 'Every other job, by department',
  })
  otherDepartments: CrewDepartmentDto[];
}
