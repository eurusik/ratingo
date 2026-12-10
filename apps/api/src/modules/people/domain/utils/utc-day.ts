const ISO_DATE_LENGTH = 10;

export function utcDayOf(moment: Date): string {
  return moment.toISOString().slice(0, ISO_DATE_LENGTH);
}
