import type { CSSProperties } from 'react';
import { BrandIcon } from '@ratingo/ui/brand';
import { BRAND_NAME } from '@/shared/config';

export { BrandIcon };

export const BRAND_LOCKUP = {
  iconSize: 32,
  gap: 8,
  fontSize: 18,
  lineHeight: 28,
  fontWeight: 800,
  letterSpacingEm: -0.025,
} as const;

const inEm = (pixels: number) => `${pixels / BRAND_LOCKUP.fontSize}em`;

export const BRAND_ICON_EM = inEm(BRAND_LOCKUP.iconSize);

export const BRAND_LOCKUP_STYLE: CSSProperties = {
  gap: inEm(BRAND_LOCKUP.gap),
  lineHeight: inEm(BRAND_LOCKUP.lineHeight),
  fontWeight: BRAND_LOCKUP.fontWeight,
  letterSpacing: `${BRAND_LOCKUP.letterSpacingEm}em`,
};

export function BrandMark({ size = BRAND_LOCKUP.iconSize }: { size?: number | string }) {
  return (
    <>
      <BrandIcon size={size} />
      {BRAND_NAME}
    </>
  );
}
