export const REWATCH_ERRORS = {
  NOT_A_SHOW: 'Only a show can be watched again episode by episode',
  NOT_WATCHED: 'Cannot start again: the show is not watched yet',
  NO_EPISODES: 'Cannot start again: no episode of the show has aired',
  ANOTHER_ACTIVE: 'This show is already being watched again',
  ID_TAKEN: 'This viewing id is already used',
  NOT_FOUND: 'Rewatch not found',
} as const;
