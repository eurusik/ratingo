import { CalendarDays, Images, MonitorSmartphone, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { HighlightList } from '@/shared/ui';

const NEWS = [
  { key: 'details', icon: CalendarDays, tone: 'bg-accent' },
  { key: 'phoneBackdrop', icon: MonitorSmartphone, tone: 'bg-violet-600' },
  { key: 'stills', icon: Images, tone: 'bg-green-600' },
] as const satisfies {
  key: string;
  icon: LucideIcon;
  tone: string;
}[];

export function ModerationNews() {
  const { dict } = useTranslation();
  const { items } = dict.moderatorWelcome.news;

  return <HighlightList highlights={NEWS.map((item) => ({ ...item, ...items[item.key] }))} />;
}
