import type { LucideIcon } from 'lucide-react';

export interface RowMenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  swipeLabel?: string;
  href?: string;
  isDanger?: boolean;
  onAction?: () => void;
}

export interface RowMenu {
  label: string;
  items: readonly RowMenuItem[];
  destructive?: RowMenuItem;
  swipe?: readonly RowMenuItem[];
  isPhoneOnly?: boolean;
}
