'use client';

import { useTranslation } from '@/shared/i18n';
import { useRevealedRows, type RevealedRows } from '@/shared/lib';
import { ShowMore } from '@/shared/ui';
import type { RowMatch } from '../model/credit-search';
import { CreditPersonRow } from './credit-person-row';
import { CREDIT_LIST_LAYOUT, type CreditListLayout } from './credit-list-layout';

interface CreditListProps {
  items: readonly RowMatch[];
  layout: CreditListLayout;
}

export function CreditList({ items, layout }: CreditListProps) {
  return (
    <ul className={CREDIT_LIST_LAYOUT[layout]}>
      {items.map((match, order) => (
        <li key={match.row.key}>
          <CreditPersonRow match={match} order={order} />
        </li>
      ))}
    </ul>
  );
}

export function CreditShowMore<T>({ reveal }: { reveal: RevealedRows<T> }) {
  const { dict } = useTranslation();

  return (
    <ShowMore
      hasMore={reveal.hasMore}
      label={dict.credits.showMore}
      loadingLabel={dict.common.loading}
      rearmKey={reveal.shownCount}
      hasBackToTop={false}
      onMore={reveal.showMore}
    />
  );
}

export function PagedCreditList({
  items,
  layout,
  resetKey,
  memorySlot,
}: CreditListProps & { resetKey: string; memorySlot: string }) {
  const reveal = useRevealedRows(items, resetKey, memorySlot);

  return (
    <>
      <CreditList items={reveal.shown} layout={layout} />
      <CreditShowMore reveal={reveal} />
    </>
  );
}
