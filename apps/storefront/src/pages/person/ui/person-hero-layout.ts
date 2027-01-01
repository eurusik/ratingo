export const PERSON_HERO_FRAME =
  'relative -mt-(--page-top) pt-[calc(var(--safe-top)+4rem)] md:-mx-(--page-gutter) md:px-(--page-gutter) md:pt-[calc(var(--page-top)+1.5rem)]';

const HERO_GRID_FRAME =
  'grid grid-cols-[120px_minmax(0,1fr)] items-end gap-x-4 gap-y-5 px-4 md:grid-cols-[240px_minmax(0,1fr)] md:items-start md:gap-x-8 md:gap-y-3.5 md:px-0';

const HERO_AREAS =
  "[grid-template-areas:'photo_title'_'actions_actions'_'bio_bio'] md:grid-rows-[auto_auto_1fr] md:[grid-template-areas:'photo_title'_'photo_actions'_'photo_bio']";

const HERO_AREAS_WITH_PROGRESS =
  "[grid-template-areas:'photo_title'_'actions_actions'_'progress_progress'_'bio_bio'] md:grid-rows-[auto_auto_auto_1fr] md:[grid-template-areas:'photo_title'_'photo_actions'_'photo_progress'_'photo_bio']";

const HERO_PROGRESS_COLUMN =
  "lg:grid-cols-[240px_minmax(0,1fr)_minmax(17.5rem,20rem)] lg:grid-rows-[auto_auto_1fr] lg:[grid-template-areas:'photo_title_progress'_'photo_actions_progress'_'photo_bio_progress']";

export const PERSON_HERO_GRID = `${HERO_GRID_FRAME} ${HERO_AREAS}`;

export const PERSON_HERO_GRID_WITH_PROGRESS = `${HERO_GRID_FRAME} ${HERO_AREAS_WITH_PROGRESS} ${HERO_PROGRESS_COLUMN}`;

export const PERSON_HERO_PROGRESS_AREA =
  'min-w-0 [grid-area:progress] md:max-w-[62ch] lg:ms-2 lg:max-w-none lg:self-start';

export const PERSON_HERO_BACK = 'mb-4 hidden md:block';

export const PERSON_HERO_PHOTO_AREA = '[grid-area:photo]';

export const PERSON_HERO_TITLE_AREA =
  'flex min-w-0 flex-col gap-2 pb-1 [grid-area:title] md:max-w-180 md:gap-3.5 md:pt-2 md:pb-0';

export const PERSON_HERO_ACTIONS_AREA = 'flex min-w-0 flex-col gap-5 [grid-area:actions] md:mt-1';

export const PERSON_HERO_BIO_AREA = 'mt-1 min-w-0 [grid-area:bio]';

export const PERSON_IDENTITY_TEXT = 'text-[15px] leading-snug md:text-lg';

export const PERSON_FOLLOW_BLOCK = 'flex flex-col gap-2 md:items-start';

export const PERSON_FOLLOW_HINT = 'text-center text-[13px] text-muted md:text-start';

export const PERSON_BIO_BLOCK = 'flex flex-col gap-2 md:max-w-[62ch]';

export const PERSON_BIO_SOURCE_LINE =
  'flex min-h-7 flex-wrap items-center gap-1 text-[13px] text-muted';

export const PERSON_BIO_SOURCE_LINK =
  'whitespace-nowrap rounded-sm text-muted underline decoration-separator underline-offset-2 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus';

export const PERSON_GLOW_FRAME =
  'pointer-events-none -top-(--page-top) bottom-auto -z-10 h-[29.375rem] md:h-[38.75rem]';

export const PERSON_GLOW_FADE =
  'absolute inset-0 bg-linear-to-b from-transparent from-55% to-background to-96%';
