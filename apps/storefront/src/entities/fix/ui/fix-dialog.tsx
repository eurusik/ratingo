'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { ConfirmDialog, ResponsiveDialog, type ConfirmCopy } from '@/shared/ui';

type LeaveWay = 'back' | 'close';

interface PhoneHeaderProps {
  title: string;
  hasBack: boolean;
  onLeave: () => void;
}

function PhoneHeader({ title, hasBack, onLeave }: PhoneHeaderProps) {
  const { dict } = useTranslation();

  return (
    <div className="sticky -top-2 z-20 -mx-5 -my-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-overlay px-5 py-2">
      <Button
        variant="ghost"
        onPress={onLeave}
        className={cn(
          'min-h-tap min-w-tap justify-self-start',
          hasBack ? '-ms-4 gap-1 ps-2' : '-ms-3',
        )}
      >
        {hasBack ? <ChevronLeft aria-hidden className="size-5" /> : null}
        {hasBack ? dict.fixText.back : dict.fixText.cancel}
      </Button>
      <span aria-hidden className="truncate text-[17px] font-bold">
        {title}
      </span>
      <span aria-hidden />
    </div>
  );
}

interface FixDialogProps {
  title: string;
  isOpen: boolean;
  isWide?: boolean;
  isOverDialog?: boolean;
  hasSteps?: boolean;
  openedSteps?: number;
  isBusy: boolean;
  hasUnsaved: boolean;
  keepsUnsavedOnBack?: boolean;
  leaveCopy: ConfirmCopy;
  footer?: ReactNode;
  onSheetSettledOpen?: () => void;
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function FixDialog({
  title,
  isOpen,
  isWide,
  hasSteps = false,
  openedSteps = 0,
  isBusy,
  hasUnsaved,
  keepsUnsavedOnBack = false,
  leaveCopy,
  footer,
  onSheetSettledOpen,
  onBack,
  isOverDialog = onBack !== undefined,
  onClose,
  children,
}: FixDialogProps) {
  const { dict } = useTranslation();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [asking, setAsking] = useState<LeaveWay>();

  const leave = (way: LeaveWay) => {
    setAsking(undefined);
    if (way === 'back' && onBack) onBack();
    else onClose();
  };
  const requestLeave = (way: LeaveWay) => {
    if (isBusy) return;
    if (hasUnsaved && !(way === 'back' && keepsUnsavedOnBack)) setAsking(way);
    else leave(way);
  };
  const goBack = () => requestLeave('back');

  return (
    <>
      <ResponsiveDialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) requestLeave('close');
        }}
        onSystemBack={goBack}
        backSteps={openedSteps + 1}
        onSheetSettledOpen={onSheetSettledOpen}
        title={title}
        size="full"
        isWide={isWide}
        isHeaderless={!isDesktop}
        isOverDialog={isOverDialog}
        leading={
          isDesktop && onBack ? (
            <Button
              isIconOnly
              variant="ghost"
              aria-label={dict.fixText.back}
              onPress={goBack}
              className="-ms-2 rounded-full"
            >
              <ChevronLeft aria-hidden className="size-5" />
            </Button>
          ) : undefined
        }
        footer={footer}
      >
        <div
          className={cn(
            'flex min-h-full flex-col gap-4.5 md:h-full',
            footer ? 'pb-1' : 'pb-[max(1rem,var(--safe-bottom))] md:pb-1',
            hasSteps && 'md:h-[min(40rem,calc(100dvh-12rem))]',
          )}
        >
          {isDesktop ? null : (
            <PhoneHeader title={title} hasBack={onBack !== undefined} onLeave={goBack} />
          )}
          {children}
        </div>
      </ResponsiveDialog>
      <ConfirmDialog
        copy={leaveCopy}
        isOpen={isOpen && asking !== undefined}
        backSteps={1}
        onKeep={() => setAsking(undefined)}
        onConfirm={() => leave(asking ?? 'close')}
      />
    </>
  );
}
