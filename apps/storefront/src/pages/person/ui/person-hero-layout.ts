export const PERSON_HERO_FRAME =
  'relative -mt-(--page-top) pt-[calc(var(--safe-top)+4rem)] md:-mx-(--page-gutter) md:px-(--page-gutter) md:pt-[calc(var(--page-top)+1.5rem)]';

export const PERSON_HERO_ROW = 'flex flex-col md:flex-row md:flex-wrap md:items-start md:gap-10';

export const PERSON_HERO_GRID =
  "grid grid-cols-[120px_minmax(0,1fr)] items-end gap-x-4 gap-y-5 px-4 [grid-template-areas:'photo_title'_'actions_actions'_'bio_bio'] md:grid-cols-[240px_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:flex-[999_1_35rem] md:items-start md:gap-x-8 md:gap-y-3.5 md:px-0 md:[grid-template-areas:'photo_title'_'photo_bio'_'photo_actions']";

export const PERSON_HERO_ASIDE = 'hidden md:flex md:max-w-80 md:flex-[1_1_17.5rem] md:flex-col';

export const PERSON_HERO_PHOTO_AREA = '[grid-area:photo]';

export const PERSON_HERO_TITLE_AREA =
  'flex min-w-0 flex-col gap-2 pb-1 [grid-area:title] md:max-w-180 md:gap-3.5 md:pt-2 md:pb-0';

export const PERSON_HERO_ACTIONS_AREA = 'flex min-w-0 flex-col gap-5 [grid-area:actions] md:mt-1';

export const PERSON_HERO_BIO_AREA = 'mt-1 min-w-0 [grid-area:bio] md:mt-0';

export const PERSON_IDENTITY_TEXT = 'text-[15px] leading-snug md:text-lg';

export const PERSON_FOLLOW_BLOCK = 'flex flex-col gap-2 md:items-start';

export const PERSON_FOLLOW_HINT = 'text-center text-[13px] text-muted md:text-start';

export const PERSON_BIO_BLOCK = 'flex flex-col gap-2 md:max-w-[62ch]';

export const PERSON_GLOW_FRAME =
  'pointer-events-none -top-(--page-top) bottom-auto -z-10 h-[29.375rem] md:h-[38.75rem]';
