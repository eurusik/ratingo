export const PUBLIC_PROFILE = 'isProfilePublic';

export const PROFILE_DETAILS = ['showWatchHistory', 'showRatings', 'allowFollowers'] as const;

export type PrivacyToggle = typeof PUBLIC_PROFILE | (typeof PROFILE_DETAILS)[number];

export const PRIVACY_TOGGLE_COUNT = 1 + PROFILE_DETAILS.length;
