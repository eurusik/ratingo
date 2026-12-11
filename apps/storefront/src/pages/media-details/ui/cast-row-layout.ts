export const CAST_CARD_DESKTOP_VISIBILITY = [
  '',
  'md:@max-[16rem]:hidden',
  'md:@max-[25rem]:hidden',
  'md:@max-[34rem]:hidden',
  'md:@max-[43rem]:hidden',
  'md:@max-[52rem]:hidden',
  'md:@max-[61rem]:hidden',
  'md:@max-[70rem]:hidden',
  'md:@max-[79rem]:hidden',
  'md:@max-[88rem]:hidden',
] as const;

const SHOWN_WHEN_CLIPPED = [
  'md:@max-[7rem]:flex',
  'md:@max-[16rem]:flex',
  'md:@max-[25rem]:flex',
  'md:@max-[34rem]:flex',
  'md:@max-[43rem]:flex',
  'md:@max-[52rem]:flex',
  'md:@max-[61rem]:flex',
  'md:@max-[70rem]:flex',
  'md:@max-[79rem]:flex',
  'md:@max-[88rem]:flex',
] as const;

export function castFooterVisibility(shownCards: number, hasMoreCast: boolean): string {
  if (hasMoreCast) return '';
  return `hidden ${SHOWN_WHEN_CLIPPED[Math.max(shownCards, 1) - 1] ?? ''}`;
}

export const CAST_ROW =
  'flex w-max gap-6 ps-4 pe-4.5 md:grid md:w-full md:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] md:gap-8 md:px-0';
