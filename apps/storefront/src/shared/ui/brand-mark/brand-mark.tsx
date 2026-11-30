import { BrandIcon } from '@ratingo/ui/brand';
import { BRAND_NAME } from '@/shared/config';

export { BrandIcon };

export function BrandMark({ size }: { size?: number }) {
  return (
    <>
      <BrandIcon size={size} />
      {BRAND_NAME}
    </>
  );
}
