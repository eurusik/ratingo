export type CreditListLayout = 'card' | 'plain';

export const CREDIT_LIST_LAYOUT: Record<CreditListLayout, string> = {
  card: 'rounded-3xl bg-surface px-4 py-1 [&>li+li]:border-t [&>li+li]:border-separator md:grid md:grid-cols-2 md:gap-x-12 md:px-6 md:py-1.5 md:[&>li:nth-child(2)]:border-t-0',
  plain: '[&>li+li]:border-t [&>li+li]:border-separator',
};
