import type { MediaType } from '@/shared/api';
import { getDictionary, type Locale } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';
import { ChipNav } from '@/shared/ui';
import { creditsViewRoute, type CreditsView } from '../model/credits-view';

interface CreditTabsProps {
  type: MediaType;
  slug: string;
  current: CreditsView;
  counts: Record<CreditsView, number>;
  locale: Locale;
}

const TABS: readonly CreditsView[] = ['cast', 'crew'];

export function CreditTabs({ type, slug, current, counts, locale }: CreditTabsProps) {
  const dict = getDictionary(locale).credits;

  return (
    <ChipNav
      label={dict.tabsLabel}
      current={current}
      items={TABS.map((tab) => ({
        key: tab,
        href: creditsViewRoute(tab, type, slug),
        replace: true,
        count: counts[tab] > 0 ? formatCompactCount(locale, counts[tab]) : undefined,
        label: dict.tabs[tab],
      }))}
    />
  );
}
