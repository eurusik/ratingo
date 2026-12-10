import {
  BIOGRAPHY_SOURCE_VALUES,
  type BiographySource,
} from '@/modules/people/domain/constants/biography.constants';

export function biographySourceOf(value: string | null): BiographySource | null {
  return BIOGRAPHY_SOURCE_VALUES.find((source) => source === value) ?? null;
}
