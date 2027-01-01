const ISO_DAY_LENGTH = 10;

export function toDay(date: Date): string {
  return date.toISOString().slice(0, ISO_DAY_LENGTH);
}

export function toAirDay(airDate: Date | null): string | null {
  return airDate && toDay(airDate);
}
