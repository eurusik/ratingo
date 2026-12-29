'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { UserCardActionProvider } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { preloadWhenIdle, useCloseOnHide } from '@/shared/lib';
import type { AppointedPerson } from '../model/candidates';
import { useTeam } from '../model/team';
import { AppointDialog } from './preloaded-dialogs';

function CardAction({ person, onAppoint }: { person: AppointedPerson; onAppoint: () => void }) {
  const { dict } = useTranslation();
  const { action, roles } = dict.appointModerator;
  const team = useTeam();
  const role = team.data?.members.find(({ id }) => id === person.id)?.role;

  useEffect(() => preloadWhenIdle(AppointDialog.preload), []);

  if (team.isPending) return <Skeleton className="h-11 w-full rounded-full" />;
  if (role) {
    return (
      <p className="flex min-h-tap items-center justify-center gap-2 text-[15px] font-semibold">
        <ShieldCheck aria-hidden className="size-4.5 text-accent" />
        {roles[role]}
      </p>
    );
  }
  return (
    <Button
      variant="tertiary"
      onPress={onAppoint}
      className="min-h-tap w-full gap-2 rounded-full text-[15px] font-semibold"
    >
      <ShieldCheck aria-hidden className="size-4.5" />
      {action}
    </Button>
  );
}

export function AppointFromUserCard({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  const [request, setRequest] = useState<{ person: AppointedPerson; key: number }>();
  const [isOpen, setIsOpen] = useState(false);
  useCloseOnHide(setIsOpen);
  const close = () => setIsOpen(false);

  const cardAction = useCallback(
    (person: AppointedPerson, onStart: () => void) => (
      <CardAction
        person={person}
        onAppoint={() => {
          onStart();
          setRequest((last) => ({ person, key: (last?.key ?? 0) + 1 }));
          setIsOpen(true);
        }}
      />
    ),
    [],
  );

  return (
    <UserCardActionProvider value={isAdmin ? cardAction : null}>
      {children}
      {request ? (
        <AppointDialog
          key={request.key}
          person={request.person}
          isOpen={isOpen}
          onClose={close}
          onAppointed={close}
        />
      ) : null}
    </UserCardActionProvider>
  );
}
