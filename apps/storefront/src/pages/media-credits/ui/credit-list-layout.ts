import { cn } from '@ratingo/web-core/lib';
import { PHONE_CARD_LIST } from '@/shared/ui';

export type CreditListLayout = 'columns' | 'single' | 'plain';

export const CREDIT_LIST_LAYOUT: Record<CreditListLayout, string> = {
  columns: cn(
    PHONE_CARD_LIST,
    'md:grid md:grid-cols-2 md:gap-x-6 md:[&>li:nth-child(2)]:border-t-0',
  ),
  single: PHONE_CARD_LIST,
  plain: '[&>li+li]:border-t [&>li+li]:border-separator',
};
