'use client';

import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { FOOTER_ACTION } from './section-links';

interface SectionFooterButtonProps {
  isPending?: boolean;
  onPress: () => void;
  children: ReactNode;
}

export function SectionFooterButton({
  isPending = false,
  onPress,
  children,
}: SectionFooterButtonProps) {
  return (
    <Button
      variant="outline"
      size="lg"
      isPending={isPending}
      onPress={onPress}
      className={FOOTER_ACTION}
    >
      {children}
    </Button>
  );
}
