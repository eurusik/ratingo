export const DETAILS_HERO_BLEED =
  'absolute inset-y-0 left-1/2 w-screen -translate-x-1/2 overflow-hidden';

export const DETAILS_HERO_ART =
  'relative block aspect-2/3 w-full overflow-hidden rounded-[14px] bg-surface-secondary bg-cover bg-center shadow-[0_16px_40px_rgba(0,0,0,0.4)] ring-1 ring-white/12 ring-inset md:rounded-[20px]';

const DETAILS_HERO_TITLE_TYPE =
  'leading-[1.05] font-extrabold tracking-[-0.03em] text-balance break-words [text-shadow:0_1px_16px_color-mix(in_oklab,var(--background)_60%,transparent)]';

export const DETAILS_HERO_TITLE = `text-[30px] md:text-[52px] ${DETAILS_HERO_TITLE_TYPE}`;

const DETAILS_HERO_LONG_TITLE = `text-[30px] md:text-[40px] lg:text-[52px] ${DETAILS_HERO_TITLE_TYPE}`;

export const TABLET_LONG_TITLE_CHARS = 28;

export function isTabletLongTitle(title: string): boolean {
  return [...title.trim()].length > TABLET_LONG_TITLE_CHARS;
}

export function detailsHeroTitleClass(title: string): string {
  return isTabletLongTitle(title) ? DETAILS_HERO_LONG_TITLE : DETAILS_HERO_TITLE;
}
