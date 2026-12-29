import type { ReactElement, ReactNode } from 'react';

type PressableElement = ReactElement<{ onPress?: () => void }>;

type SheetSize = 'content' | 'full';

export interface DialogSurfaceProps {
  trigger?: PressableElement;
  isOpen?: boolean;
  onSheetSettledOpen?: () => void;
  onOpenChange?: (isOpen: boolean) => void;
  title: string;
  leading?: ReactNode;
  description?: ReactNode;
  isHeaderless?: boolean;
  isWide?: boolean;
  size?: SheetSize;
  isCoveredByFullSheet?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}
