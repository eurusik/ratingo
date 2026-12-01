export const BRAND_NAME = 'Ratingo';
export const SITE_ROOT = '/';
export const TMDB_KEY_URL = 'https://www.themoviedb.org/settings/api';
export const TRAKT_APPS_URL = 'https://trakt.tv/oauth/applications';
export const OMDB_KEY_URL = 'https://www.omdbapi.com/apikey.aspx';
export const MDBLIST_KEY_URL = 'https://mdblist.com/preferences/';

export const TMDB_FORM_ANSWERS = [
  { field: 'Type of use', answer: 'Personal' },
  { field: 'Application name', answer: 'Ratingo' },
  { field: 'Application summary', answer: 'Personal movie and TV tracker for myself' },
] as const;
export const TMDB_SITE_URL_FIELD = 'Application URL';
