export const TMDB_GENRE_TALK = 10767;
export const TMDB_GENRE_NEWS = 10763;

export const SELF_APPEARANCE_GENRE_IDS: ReadonlySet<number> = new Set([
  TMDB_GENRE_TALK,
  TMDB_GENRE_NEWS,
]);

export const SELF_CHARACTER_PATTERN = /^(?:self|himself|herself|themselves|themself)(?![a-z])/i;

export const UNCREDITED_CHARACTER_MARK = '(uncredited)';

export const MIN_TV_EPISODES_FOR_ROLE = 2;

export const DIRECTING_JOBS: ReadonlySet<string> = new Set(['director']);

export const WRITING_JOBS: ReadonlySet<string> = new Set([
  'screenplay',
  'writer',
  'story',
  'novel',
  'teleplay',
  'characters',
  'author',
  'original story',
  'original concept',
  'story by',
  'screenstory',
  'book',
  'short story',
  'comic book',
  'graphic novel',
  'theatre play',
  'play',
  'adaptation',
  'head writer',
  'co-writer',
  'staff writer',
  'dialogue',
  'original film writer',
  'scenario writer',
]);

export const CREATOR_JOBS: ReadonlySet<string> = new Set(['creator']);
