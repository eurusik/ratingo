export const DETAILS_HERO_GRID =
  "grid grid-cols-[80px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-4.5 [grid-template-areas:'title_title'_'poster_meta'_'actions_actions'] md:grid-cols-[240px_minmax(0,1fr)] md:items-end md:gap-x-10 md:gap-y-5 md:[grid-template-areas:'poster_badge'_'poster_title'_'poster_actions']";

export const DETAILS_HERO_TEXT =
  'max-md:contents md:flex md:min-w-0 md:max-w-180 md:flex-col md:gap-2.5 md:[grid-area:title]';

export const DETAILS_HERO_BLUR_MASK =
  '[mask-image:linear-gradient(to_bottom,transparent_110px,black_210px)] md:[mask-image:linear-gradient(to_top,black_15%,transparent_65%),linear-gradient(to_right,black_25%,transparent_60%)]';

export const DETAILS_HERO_FADE = 'hero-fade-down md:hero-fade';
