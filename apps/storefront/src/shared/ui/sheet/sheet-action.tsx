'use client';

import type { ComponentProps } from 'react';
import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';

type SheetActionProps = ComponentProps<typeof Button>;

export function SheetAction({ className, fullWidth = true, ...props }: SheetActionProps) {
  return (
    <Button
      size="lg"
      fullWidth={fullWidth}
      {...props}
      className={cn('h-13 gap-2 rounded-full text-base font-bold', className)}
    />
  );
}
