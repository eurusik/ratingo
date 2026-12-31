import { Clapperboard, History, Image, Languages, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { HighlightList } from '@/shared/ui';

const NEWS = [
  { key: 'pictures', icon: Image, tone: 'bg-accent' },
  { key: 'trailers', icon: Clapperboard, tone: 'bg-green-600' },
  { key: 'originalTitle', icon: Languages, tone: 'bg-violet-600' },
  { key: 'changes', icon: History, tone: 'bg-amber-500' },
] as const satisfies { key: string; icon: LucideIcon; tone: string }[];

export function ModerationNews() {
  const { dict } = useTranslation();
  const { items } = dict.moderatorWelcome.news;

  return <HighlightList highlights={NEWS.map((item) => ({ ...item, ...items[item.key] }))} />;
}
