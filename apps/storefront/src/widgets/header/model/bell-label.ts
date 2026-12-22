import { interpolate, useTranslation } from '@/shared/i18n';

export function shownUnreadCount(unreadCount: number, max: number): string {
  return unreadCount > max ? `${max}+` : String(unreadCount);
}

export function useBellLabel(unreadCount: number): string {
  const { dict } = useTranslation();
  return unreadCount > 0
    ? interpolate(dict.notifications.unread, { count: unreadCount })
    : dict.notifications.title;
}
