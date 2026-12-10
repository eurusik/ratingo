export const FILMOGRAPHY_SECTION = 'flex flex-col gap-2 md:gap-3';

export const FILMOGRAPHY_HEAD =
  "grid grid-cols-[minmax(0,1fr)] gap-2 [grid-template-areas:'header'_'chips'_'menus'] md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-3 md:[grid-template-areas:'header_menus'_'chips_chips']";

export const FILMOGRAPHY_HEADER_AREA = '[grid-area:header]';

export const FILMOGRAPHY_CHIPS_AREA = 'px-4 [grid-area:chips] md:px-0';

export const FILMOGRAPHY_MENUS_AREA =
  'flex items-center justify-between px-2 [grid-area:menus] md:justify-end md:gap-1 md:px-0';

export const FILMOGRAPHY_BODY = 'flex flex-col gap-6 px-4 pt-1 md:px-0 md:pt-2';
