import { AlignLeft, Bell, Clock, Info, Smartphone, Zap, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { HighlightList } from '@/shared/ui';

type HighlightKey = 'my' | 'next' | 'app' | 'faster' | 'following';

export interface Highlight {
  key: HighlightKey;
  icon: LucideIcon;
  tone: string;
}

const MY: Highlight = { key: 'my', icon: AlignLeft, tone: 'bg-accent' };
const NEXT: Highlight = { key: 'next', icon: Clock, tone: 'bg-green-600' };
const FOLLOWING: Highlight = { key: 'following', icon: Bell, tone: 'bg-amber-500' };

export const PHONE_HIGHLIGHTS: readonly Highlight[] = [
  MY,
  NEXT,
  { key: 'app', icon: Smartphone, tone: 'bg-violet-600' },
  FOLLOWING,
];

export const DESKTOP_HIGHLIGHTS: readonly Highlight[] = [
  MY,
  NEXT,
  { key: 'faster', icon: Zap, tone: 'bg-violet-600' },
  FOLLOWING,
];

interface WhatsNewHighlightsProps {
  highlights: readonly Highlight[];
  hasIosIconHint: boolean;
}

export function WhatsNewHighlights({ highlights, hasIosIconHint }: WhatsNewHighlightsProps) {
  const { dict } = useTranslation();

  return (
    <div className="flex flex-col gap-5">
      {hasIosIconHint ? (
        <p
          role="note"
          className="flex items-start gap-3 rounded-2xl bg-default px-3.5 py-3 text-sm leading-snug text-foreground/85"
        >
          <Info aria-hidden className="mt-px size-[18px] shrink-0 text-accent" />
          <span>{dict.whatsNew.iosIconHint}</span>
        </p>
      ) : null}
      <HighlightList
        highlights={highlights.map((highlight) => ({
          ...highlight,
          ...dict.whatsNew.highlights[highlight.key],
        }))}
      />
    </div>
  );
}
