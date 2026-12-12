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

export const BRAND_LOCKUP_STYLE: CSSProperties = {
  gap: BRAND_LOCKUP.gap,
  fontSize: BRAND_LOCKUP.fontSize,
  lineHeight: `${BRAND_LOCKUP.lineHeight}px`,
  fontWeight: BRAND_LOCKUP.fontWeight,
  letterSpacing: `${BRAND_LOCKUP.letterSpacingEm}em`,
};

export function BrandMark({ size = BRAND_LOCKUP.iconSize }: { size?: number }) {
  return (
    <>
      <BrandIcon size={size} />
      {BRAND_NAME}
    </>
  );
}
