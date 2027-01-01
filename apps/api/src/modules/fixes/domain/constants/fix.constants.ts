export const FixEntityKind = { MEDIA: 'media', EPISODE: 'episode' } as const;
export type FixEntityKindType = (typeof FixEntityKind)[keyof typeof FixEntityKind];

export const FixField = {
  MEDIA_TITLE: 'media.title',
  MEDIA_ORIGINAL_TITLE: 'media.originalTitle',
  MEDIA_ENGLISH_TITLE: 'media.englishTitle',
  MEDIA_OVERVIEW: 'media.overview',
  MEDIA_POSTER: 'media.posterPath',
  MEDIA_BACKDROP: 'media.backdropPath',
  MEDIA_MOBILE_BACKDROP: 'media.mobileBackdropPath',
  MEDIA_TAGLINE: 'media.tagline',
  MEDIA_RELEASE_DATE: 'media.releaseDate',
  MEDIA_THEATRICAL_RELEASE_DATE: 'media.theatricalReleaseDate',
  MEDIA_DIGITAL_RELEASE_DATE: 'media.digitalReleaseDate',
  MEDIA_RUNTIME: 'media.runtime',
  MEDIA_AGE_RATING: 'media.ageRating',
  MEDIA_VIDEOS: 'media.videos',
  MEDIA_STILLS: 'media.stills',
  EPISODE_TITLE: 'episode.title',
  EPISODE_OVERVIEW: 'episode.overview',
} as const;
export type FixFieldType = (typeof FixField)[keyof typeof FixField];
export type PictureFixField =
  | typeof FixField.MEDIA_POSTER
  | typeof FixField.MEDIA_BACKDROP
  | typeof FixField.MEDIA_MOBILE_BACKDROP;
export type MovieFactFixField =
  | typeof FixField.MEDIA_THEATRICAL_RELEASE_DATE
  | typeof FixField.MEDIA_DIGITAL_RELEASE_DATE
  | typeof FixField.MEDIA_RUNTIME;
export type FactFixField =
  MovieFactFixField | typeof FixField.MEDIA_RELEASE_DATE | typeof FixField.MEDIA_AGE_RATING;
export type TrailerFixField = typeof FixField.MEDIA_VIDEOS;
export type StillFixField = typeof FixField.MEDIA_STILLS;
export type ListItemFixField = TrailerFixField | StillFixField;
export type TextFixField = Exclude<FixFieldType, PictureFixField | FactFixField | ListItemFixField>;

export const FixState = {
  PENDING: 'pending',
  PUBLISHED: 'published',
  REJECTED: 'rejected',
  ALREADY_FIXED: 'already_fixed',
  REVERTED: 'reverted',
  WITHDRAWN: 'withdrawn',
  CLOSED: 'closed',
} as const;
export type FixStateType = (typeof FixState)[keyof typeof FixState];

export const FixReviewMode = { PRE: 'pre', DIRECT: 'direct' } as const;
export type FixReviewModeType = (typeof FixReviewMode)[keyof typeof FixReviewMode];

export const FixReason = {
  OFFICIAL_TRANSLATION: 'official_translation',
  INACCURATE: 'inaccurate',
  SPOILER: 'spoiler',
  COPIED_OR_RUSSIAN: 'copied_or_russian',
  WATERMARK_OR_FANMADE: 'watermark_or_fanmade',
  LOW_QUALITY: 'low_quality',
  WRONG_TITLE: 'wrong_title',
  NOT_OFFICIAL: 'not_official',
  VIDEO_BROKEN: 'video_broken',
  OTHER: 'other',
} as const;
export type FixReasonType = (typeof FixReason)[keyof typeof FixReason];

export const FixWarning = { RUSSIAN_LETTERS: 'ru_letters' } as const;
export type FixWarningType = (typeof FixWarning)[keyof typeof FixWarning];

export const FixFlag = { TARGET_CHANGED: 'target_changed', TARGET_GONE: 'target_gone' } as const;
export type FixFlagType = (typeof FixFlag)[keyof typeof FixFlag];

export const SourceChangeRule = { KEEP_OURS: 'keep_ours', YIELD: 'yield' } as const;
export type SourceChangeRuleType = (typeof SourceChangeRule)[keyof typeof SourceChangeRule];

export const RECALL_WINDOW_MS = 10 * 60 * 1000;

export const FIX_OPERATION = 'set' as const;
