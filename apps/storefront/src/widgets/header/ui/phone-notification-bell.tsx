'use client';

import { Bell } from 'lucide-react';
import { useUnreadNotificationCount } from '@/entities/notification';
import { NOTIFICATIONS_ROUTE } from '@/shared/config';
import { ForwardLink } from '@/shared/ui';
import { shownUnreadCount, useBellLabel } from '../model/bell-label';
import { useBellSignal } from '../model/use-bell-signal';

const MAX_SHOWN_COUNT = 9;

export function PhoneNotificationBell() {
  const unreadCount = useUnreadNotificationCount();
  const label = useBellLabel(unreadCount);
  const { bell, counter } = useBellSignal(unreadCount);

  return (
    <ForwardLink
      href={NOTIFICATIONS_ROUTE}
      aria-label={label}
      className="group inline-flex size-tap items-center justify-center rounded-full text-foreground outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus"
    >
      <span className="relative flex size-10 items-center justify-center rounded-full bg-header-control transition-colors group-hover:bg-default-hover">
        <span ref={bell} className="origin-[50%_8%]">
          <Bell aria-hidden strokeWidth={2} className="size-6" />
        </span>
        {unreadCount > 0 ? (
          <span
            ref={counter}
            className="absolute -top-[3px] -right-[5px] flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-strong px-[5px] text-xs leading-none font-bold text-white tabular-nums ring-[2.5px] ring-background"
          >
            {shownUnreadCount(unreadCount, MAX_SHOWN_COUNT)}
          </span>
        ) : null}
      </span>
    </ForwardLink>
  );
}
