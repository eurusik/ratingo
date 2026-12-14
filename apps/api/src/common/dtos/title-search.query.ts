import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';

import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export const TITLE_SEARCH_MAX_LENGTH = 100;

function trimmedOrUndefined(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

export function TitleSearchQuery() {
  return applyDecorators(
    ApiPropertyOptional({
      type: String,
      maxLength: TITLE_SEARCH_MAX_LENGTH,
      description:
        'Finds titles by their Ukrainian, original or alternative names, tolerating typos from three characters',
    }),
    IsOptional(),
    Transform(({ value }) => trimmedOrUndefined(value)),
    IsString(),
    MaxLength(TITLE_SEARCH_MAX_LENGTH),
  );
}
