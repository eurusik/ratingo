import { RefreshCw, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { HighlightList } from '@/shared/ui';

const NEWS = [{ key: 'refresh', icon: RefreshCw, tone: 'bg-accent' }] as const satisfies {
  key: string;
  icon: LucideIcon;
  tone: string;
}[];

export function ModerationNews() {
  const { dict } = useTranslation();
  const { items } = dict.moderatorWelcome.news;

  return <HighlightList highlights={NEWS.map((item) => ({ ...item, ...items[item.key] }))} />;
}
