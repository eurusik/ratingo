'use client';

import { useState } from 'react';
import { Badge, Button, Popover } from '@heroui/react';
import { Bell } from 'lucide-react';
import { useUnreadNotificationCount } from '@/entities/notification';
import { shownUnreadCount, useBellLabel } from '../model/bell-label';
import { useBellSignal } from '../model/use-bell-signal';
import { NotificationPanel } from './notification-panel';

const MAX_SHOWN_COUNT = 99;

function BellIcon({ unreadCount }: { unreadCount: number }) {
  const { bell, counter } = useBellSignal(unreadCount);

  return (
    <Badge.Anchor>
      <span ref={bell} className="origin-[50%_8%]">
        <Bell aria-hidden className="size-5" />
      </span>
      {unreadCount > 0 ? (
        <Badge ref={counter} color="accent" size="sm" className="tabular-nums">
          {shownUnreadCount(unreadCount, MAX_SHOWN_COUNT)}
        </Badge>
      ) : null}
    </Badge.Anchor>
  );
}

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const unreadCount = useUnreadNotificationCount();
  const label = useBellLabel(unreadCount);

  return (
    <Popover isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button isIconOnly variant="ghost" className="size-11 rounded-full" aria-label={label}>
        <BellIcon unreadCount={unreadCount} />
      </Button>
      <Popover.Content placement="bottom end" className="w-96">
        <Popover.Dialog>
          <NotificationPanel unreadCount={unreadCount} onNavigate={() => setIsOpen(false)} />
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}
