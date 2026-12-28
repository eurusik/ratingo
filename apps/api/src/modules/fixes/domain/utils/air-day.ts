const ISO_DAY_LENGTH = 10;

export function toAirDay(airDate: Date | null): string | null {
  return airDate?.toISOString().slice(0, ISO_DAY_LENGTH) ?? null;
}
