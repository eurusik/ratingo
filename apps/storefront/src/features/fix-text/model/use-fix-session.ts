'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { preloadWhenIdle, useCloseOnHide } from '@/shared/lib';

export interface FixSession {
  canFix: boolean;
  id: number;
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

export function useFixSession(preloadDialog: () => Promise<unknown>): FixSession {
  const { canModerate: canFix } = useAuth();
  const [id, setId] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  useCloseOnHide(setIsOpen);
  useEffect(() => (canFix ? preloadWhenIdle(preloadDialog) : undefined), [canFix, preloadDialog]);

  return {
    canFix,
    id,
    isOpen,
    open: () => {
      setId((current) => current + 1);
      setIsOpen(true);
    },
    close: () => setIsOpen(false),
  };
}
