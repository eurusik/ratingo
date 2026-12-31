import type { ReactElement, ReactNode } from 'react';

type PressableElement = ReactElement<{ onPress?: () => void }>;

type SheetSize = 'content' | 'full';

export interface DialogSurfaceProps {
  trigger?: PressableElement;
  isOpen?: boolean;
  onSheetSettledOpen?: () => void;
  onOpenChange?: (isOpen: boolean) => void;
  onSystemBack?: () => void;
  backSteps?: number;
  title: string;
  leading?: ReactNode;
  description?: ReactNode;
  isHeaderless?: boolean;
  isWide?: boolean;
  size?: SheetSize;
  isCovered?: boolean;
  isOverDialog?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}
