export const MEDIA_CREDIT_KIND = {
  CAST: 'cast',
  CREW: 'crew',
} as const;

export type MediaCreditKind = (typeof MEDIA_CREDIT_KIND)[keyof typeof MEDIA_CREDIT_KIND];
