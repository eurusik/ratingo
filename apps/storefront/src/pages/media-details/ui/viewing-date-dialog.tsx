'use client';

import { Skeleton } from '@heroui/react';
import { Trash2 } from 'lucide-react';
import { interpolate, useTranslation } from '@/shared/i18n';
import { createPreloadedComponent } from '@/shared/lib';
import { ResponsiveDialog, SheetAction } from '@/shared/ui';

const ViewingCalendar = createPreloadedComponent(
  () => import('./viewing-calendar').then((module) => module.ViewingCalendar),
  <Skeleton className="h-90 w-full rounded-3xl" />,
);

export const preloadViewingCalendar = ViewingCalendar.preload;

interface ViewingDateDialogProps {
  title: string;
  number: number;
  day: string;
  today: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onDayChange: (day: string) => void;
  onSave: () => void;
  onRemove?: () => void;
}

export function ViewingDateDialog({
  title,
  number,
  day,
  today,
  isOpen,
  onOpenChange,
  onDayChange,
  onSave,
  onRemove,
}: ViewingDateDialogProps) {
  const copy = useTranslation().dict.details.viewings;

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={interpolate(copy.number, { number })}
      description={title}
      footer={
        <div className="flex w-full flex-col gap-2.5">
          <SheetAction onPress={onSave}>{copy.save}</SheetAction>
          {onRemove ? (
            <SheetAction variant="danger-soft" onPress={onRemove}>
              <Trash2 aria-hidden className="size-4.5" />
              {copy.remove}
            </SheetAction>
          ) : null}
        </div>
      }
    >
      <ViewingCalendar day={day} lastDay={today} onChange={onDayChange} />
    </ResponsiveDialog>
  );
}
