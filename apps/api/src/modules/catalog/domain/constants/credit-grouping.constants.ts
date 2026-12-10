export const MOVIE_MAIN_CAST_SIZE = 10;
export const ANTHOLOGY_MAIN_CAST_SIZE = 8;
export const RECURRING_MIN_EPISODES = 5;
export const CHARACTER_SEPARATOR = ' / ';

export const KEY_CREW_JOB_CODES = [
  'creator',
  'director',
  'screenplay',
  'writer',
  'novel',
  'story',
  'original_music_composer',
  'director_of_photography',
  'editor',
  'production_design',
  'costume_design',
  'casting',
] as const;

export const PRODUCER_JOB_CODES = ['producer', 'executive_producer'] as const;

export const UNKNOWN_DEPARTMENT_CODE = 'crew';
export const UNKNOWN_JOB_CODE = 'other';

export const DEPARTMENT_CODE_ORDER = [
  'directing',
  'writing',
  'production',
  'camera',
  'editing',
  'art',
  'costume_and_make_up',
  'sound',
  'visual_effects',
  'lighting',
  'crew',
] as const;
