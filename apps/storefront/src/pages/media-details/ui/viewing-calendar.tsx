'use client';

import { Calendar } from '@heroui/react';
import { parseDate } from '@internationalized/date';
import { useTranslation } from '@/shared/i18n';

const WEEKS_SHOWN = 6;

interface ViewingCalendarProps {
  day: string;
  lastDay: string;
  onChange: (day: string) => void;
}

export function ViewingCalendar({ day, lastDay, onChange }: ViewingCalendarProps) {
  const { calendar, pickYear, previousMonth, nextMonth } = useTranslation().dict.details.viewings;

  return (
    <Calendar
      aria-label={calendar}
      value={parseDate(day)}
      maxValue={parseDate(lastDay)}
      weeksInMonth={WEEKS_SHOWN}
      onChange={(date) => onChange(date.toString())}
      className="w-full max-w-none"
    >
      <Calendar.Header>
        <Calendar.YearPickerTrigger
          aria-label={pickYear}
          className="transition-opacity hover:opacity-85"
        >
          <Calendar.YearPickerTriggerHeading />
          <Calendar.YearPickerTriggerIndicator />
        </Calendar.YearPickerTrigger>
        <Calendar.NavButton slot="previous" aria-label={previousMonth} />
        <Calendar.NavButton slot="next" aria-label={nextMonth} />
      </Calendar.Header>
      <Calendar.Grid>
        <Calendar.GridHeader>
          {(weekday) => <Calendar.HeaderCell>{weekday}</Calendar.HeaderCell>}
        </Calendar.GridHeader>
        <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
      </Calendar.Grid>
      <Calendar.YearPickerGrid>
        <Calendar.YearPickerGridBody>
          {({ year }) => <Calendar.YearPickerCell year={year} />}
        </Calendar.YearPickerGridBody>
      </Calendar.YearPickerGrid>
    </Calendar>
  );
}
