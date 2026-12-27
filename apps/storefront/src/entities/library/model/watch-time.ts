import { formatNumber, interpolate } from '@/shared/i18n';

const MINUTES_PER_HOUR = 60;
const WHOLE_HOURS_FROM = 10;

export interface WatchTimeTexts {
  hours: string;
  minutes: string;
  hoursAndMinutes: string;
}

export function formatWatchTime(minutes: number, texts: WatchTimeTexts, locale: string): string {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  if (hours >= WHOLE_HOURS_FROM || rest === 0) {
    const rounded = Math.round(minutes / MINUTES_PER_HOUR);
    return interpolate(texts.hours, { hours: formatNumber(locale, rounded) });
  }
  if (hours === 0) return interpolate(texts.minutes, { minutes: rest });
  return interpolate(texts.hoursAndMinutes, { hours, minutes: rest });
}
