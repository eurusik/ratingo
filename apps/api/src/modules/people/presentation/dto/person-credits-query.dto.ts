import { ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

import { TransformRawQueryBoolean } from '@/common/dtos/raw-boolean-query.transform';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';
import {
  PERSON_CREDITS_DECADE,
  PERSON_CREDITS_SORT,
  PERSON_CREDITS_SORT_VALUES,
  PERSON_PAGE_LIMITS,
  type PersonCreditsSort,
} from '@/modules/people/domain/constants/person-page.constants';

export class PersonCreditsQueryDto {
  @ApiPropertyOptional({
    enum: CREDIT_GROUP_VALUES,
    enumName: 'PersonCreditGroup',
    description: "Credit group. Defaults to the group of the person's known-for department.",
  })
  @IsOptional()
  @IsEnum(CREDIT_GROUP_VALUES)
  group?: CreditGroup;

  @ApiPropertyOptional({ enum: MediaType, enumName: 'PersonCreditMediaType' })
  @IsOptional()
  @IsEnum(MediaType)
  type?: MediaType;

  @ApiPropertyOptional({
    example: 2010,
    minimum: PERSON_CREDITS_DECADE.MIN_YEAR,
    maximum: PERSON_CREDITS_DECADE.MAX_YEAR,
    description: 'Any year inside the wanted decade; undated credits are excluded',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PERSON_CREDITS_DECADE.MIN_YEAR)
  @Max(PERSON_CREDITS_DECADE.MAX_YEAR)
  decade?: number;

  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description: 'Only upcoming credits: future-dated, or undated and not in the baseline',
  })
  @IsOptional()
  @TransformRawQueryBoolean()
  upcoming: boolean = false;

  @ApiPropertyOptional({
    enum: PERSON_CREDITS_SORT_VALUES,
    enumName: 'PersonCreditsSort',
    default: PERSON_CREDITS_SORT.NEWEST,
  })
  @IsOptional()
  @IsEnum(PERSON_CREDITS_SORT_VALUES)
  sort: PersonCreditsSort = PERSON_CREDITS_SORT.NEWEST;

  @ApiPropertyOptional({
    default: PERSON_PAGE_LIMITS.CREDITS_DEFAULT,
    minimum: 1,
    maximum: PERSON_PAGE_LIMITS.CREDITS_MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PERSON_PAGE_LIMITS.CREDITS_MAX)
  limit: number = PERSON_PAGE_LIMITS.CREDITS_DEFAULT;

  @ApiPropertyOptional({
    default: 0,
    minimum: 0,
    maximum: PERSON_PAGE_LIMITS.CREDITS_MAX_OFFSET,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(PERSON_PAGE_LIMITS.CREDITS_MAX_OFFSET)
  offset: number = 0;
}
