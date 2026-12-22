'use client';

import { Button } from '@heroui/react';
import { Bell, BellOff } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { useThreadMute, type MutedThread } from '../model/use-thread-mute';

interface ThreadMuteButtonProps {
  thread: MutedThread;
  isMuted: boolean;
}

export function ThreadMuteButton({ thread, isMuted }: ThreadMuteButtonProps) {
  const { dict } = useTranslation();
  const mute = useThreadMute();
  const copy = dict.notifications.thread;
  const Icon = isMuted ? Bell : BellOff;

  return (
    <Button
      variant="ghost"
      size="sm"
      onPress={() => mute(thread, !isMuted)}
      className="-ms-2.5 min-h-tap self-start rounded-full px-2.5 text-[13px] font-semibold text-muted"
    >
      <Icon aria-hidden className="size-4" />
      {isMuted ? copy.unmute : copy.mute}
    </Button>
  );
}
