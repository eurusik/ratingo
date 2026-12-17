import { registerAs } from '@nestjs/config';

import {
  RATINGO_PROFILE,
  type RatingoProfile,
  resolveRatingoProfile,
} from '@/common/runtime/ratingo-profile';
import { ENTITY_DOCS_SELFHOST_BUDGET_BYTES } from '@/modules/entity-docs/domain/constants/entity-doc.constants';

export interface EntityDocsConfig {
  profile: RatingoProfile;
  budgetBytes: number | null;
}

const BUDGET_BYTES_BY_PROFILE: Record<RatingoProfile, number | null> = {
  [RATINGO_PROFILE.CLOUD]: null,
  [RATINGO_PROFILE.SELFHOST]: ENTITY_DOCS_SELFHOST_BUDGET_BYTES,
};

export function resolveEntityDocsConfig(env: NodeJS.ProcessEnv): EntityDocsConfig {
  const profile = resolveRatingoProfile(env.RATINGO_PROFILE);
  return { profile, budgetBytes: BUDGET_BYTES_BY_PROFILE[profile] };
}

export default registerAs('entityDocs', (): EntityDocsConfig =>
  resolveEntityDocsConfig(process.env),
);
