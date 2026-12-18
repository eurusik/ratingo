export const RATINGO_PROFILE = {
  CLOUD: 'cloud',
  SELFHOST: 'selfhost',
} as const;

export type RatingoProfile = (typeof RATINGO_PROFILE)[keyof typeof RATINGO_PROFILE];

export const RATINGO_PROFILE_VALUES: readonly string[] = Object.values(RATINGO_PROFILE);

export function resolveRatingoProfile(raw: string | undefined): RatingoProfile {
  const profile = raw?.trim().toLowerCase() ?? '';
  return RATINGO_PROFILE_VALUES.includes(profile)
    ? (profile as RatingoProfile)
    : RATINGO_PROFILE.CLOUD;
}
