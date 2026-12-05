import { kyivDateKey } from '../model/calendar-dates';
import { CalendarLoadingView } from './calendar-loading-view';
import { CalendarView } from './calendar-view';

export function CalendarPage() {
  return <CalendarView today={kyivDateKey(new Date())} />;
}

export function CalendarPageSkeleton({ label }: { label: string }) {
  return <CalendarLoadingView today={kyivDateKey(new Date())} label={label} />;
}
