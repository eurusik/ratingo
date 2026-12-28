function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export function localMonthKey(date: Date): string {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}`;
}

export function localDayKey(date: Date): string {
  return `${localMonthKey(date)}-${twoDigits(date.getDate())}`;
}
