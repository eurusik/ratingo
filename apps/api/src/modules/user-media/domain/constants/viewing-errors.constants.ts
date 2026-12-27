export const VIEWING_ERRORS = {
  NOT_WATCHED: 'Cannot add a viewing: the title is not watched yet',
  NOT_A_MOVIE: 'Viewings of a show cannot be changed one by one',
  ID_TAKEN: 'This viewing id is already used',
  NOT_FOUND: 'Viewing not found',
  LAST_VIEWING: 'Cannot delete the only viewing: remove the title from the library instead',
  IMPOSSIBLE_DATE: 'watchedAt must be a real date between 1900 and today',
} as const;
