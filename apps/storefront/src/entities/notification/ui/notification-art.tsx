import { ArrowDownToLine, ShieldCheck } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { MEDIA_ROW_POSTER } from '@/shared/ui';
import type { NotificationTarget } from '../model/notification-target';

const LOOK = {
  import: { Icon: ArrowDownToLine, tone: 'bg-default' },
  moderation: { Icon: ShieldCheck, tone: 'bg-accent-soft' },
} as const satisfies Record<NonNullable<NotificationTarget['icon']>, object>;

export function NotificationArt({ icon }: { icon: keyof typeof LOOK }) {
  const { Icon, tone } = LOOK[icon];
  return (
    <span
      aria-hidden
      className={cn(
        'poster-outline flex shrink-0 items-center justify-center text-accent',
        MEDIA_ROW_POSTER,
        tone,
      )}
    >
      <Icon className="size-6.5" strokeWidth={2} />
    </span>
  );
}
