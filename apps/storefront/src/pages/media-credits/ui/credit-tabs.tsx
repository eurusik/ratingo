import type { MediaType } from '@/shared/api';
import { mediaCastRoute, mediaCrewRoute } from '@/shared/config';
import { getDictionary, type Locale } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';
import { LinkChip } from '@/shared/ui';
import type { CreditsView } from '../model/credits-view';

interface CreditTabsProps {
  type: MediaType;
  slug: string;
  current: CreditsView;
  counts: Record<CreditsView, number>;
  locale: Locale;
}

const TAB_ROUTE = { cast: mediaCastRoute, crew: mediaCrewRoute } as const;
const TABS: readonly CreditsView[] = ['cast', 'crew'];

export function CreditTabs({ type, slug, current, counts, locale }: CreditTabsProps) {
  const dict = getDictionary(locale).credits;

  return (
    <nav aria-label={dict.tabsLabel} className="w-max">
      <ul className="flex gap-2">
        {TABS.map((tab) => (
          <li key={tab} className="shrink-0">
            <LinkChip
              href={TAB_ROUTE[tab](type, slug)}
              replace
              isCurrent={tab === current}
              count={counts[tab] > 0 ? formatCompactCount(locale, counts[tab]) : undefined}
            >
              {dict.tabs[tab]}
            </LinkChip>
          </li>
        ))}
      </ul>
    </nav>
  );
}
