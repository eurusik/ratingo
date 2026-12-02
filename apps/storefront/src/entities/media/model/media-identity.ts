import type { MediaType } from '@/shared/api';
import type { Dictionary } from '@/shared/i18n';

interface IdentitySource {
  type: MediaType;
  year?: number;
}

export function mediaIdentity({ type, year }: IdentitySource, dict: Dictionary): string {
  return [dict.media.type[type], year].filter(Boolean).join(' · ');
}
