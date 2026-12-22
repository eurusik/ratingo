'use client';

import { useSyncExternalStore } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { tokenStorage, useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import { openAuth } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { PhoneNotificationBell } from './phone-notification-bell';
import { ProfileSheet } from './profile-sheet';

const WIDTH_OF_BELL_AND_AVATAR = 'min-w-23';

const BELL_AND_AVATAR = '-me-0.5 flex items-center gap-1.5';

const subscribeToNothing = () => () => {};

function useExpectsUser(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => tokenStorage.hasTokens(),
    () => false,
  );
}

function BellAndAvatarSkeleton() {
  return (
    <div aria-hidden className={BELL_AND_AVATAR}>
      <Skeleton className="m-0.5 size-10 rounded-full" />
      <Skeleton className="m-0.5 size-10 rounded-full" />
    </div>
  );
}

function PhoneSignIn() {
  const { dict } = useTranslation();
  return (
    <Button
      onPress={() => openAuth()}
      className="px-4.5 text-[15px] font-semibold after:absolute after:inset-x-0 after:-inset-y-0.5 [--button-bg-hover:var(--header-action)] [--button-bg-pressed:var(--header-action)] [--button-bg:var(--header-action)]"
    >
      {dict.header.signIn}
    </Button>
  );
}

function SessionControls() {
  const { user, isLoading } = useAuth();
  const expectsUser = useExpectsUser();

  if (isLoading) return expectsUser ? <BellAndAvatarSkeleton /> : null;
  if (!user) return <PhoneSignIn />;
  return (
    <div className={BELL_AND_AVATAR}>
      <PhoneNotificationBell />
      <ProfileSheet user={user} />
    </div>
  );
}

export function PhoneAccount({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex min-h-tap shrink-0 items-center justify-end md:hidden',
        WIDTH_OF_BELL_AND_AVATAR,
        className,
      )}
    >
      <SessionControls />
    </div>
  );
}
