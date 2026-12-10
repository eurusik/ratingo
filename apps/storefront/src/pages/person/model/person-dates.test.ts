import { ageOn, formatBirthDate, lifespanOf, serviceToday } from './person-dates';

describe('person dates', () => {
  it('counts the age in whole years up to the birthday', () => {
    expect(ageOn('1967-10-03', '2026-10-02')).toBe(58);
    expect(ageOn('1967-10-03', '2026-10-03')).toBe(59);
    expect(ageOn('1967-10-03', '2026-12-10')).toBe(59);
  });

  it('has no age without a valid birthday', () => {
    expect(ageOn(null, '2026-12-10')).toBeUndefined();
    expect(ageOn('unknown', '2026-12-10')).toBeUndefined();
    expect(ageOn('2030-01-01', '2026-12-10')).toBeUndefined();
  });

  it('writes the years of life for a deceased person', () => {
    expect(lifespanOf('1946-01-20', '2025-01-16')).toBe('1946–2025');
    expect(lifespanOf(null, '2025-01-16')).toBe('?–2025');
    expect(lifespanOf('1946-01-20', null)).toBeUndefined();
  });

  it('formats the birth date without shifting the day', () => {
    expect(formatBirthDate('uk', '1967-10-03')).toBe('3 жовтня 1967 р.');
  });

  it('keeps a year below 100 as written', () => {
    expect(formatBirthDate('en', '0050-03-01')).toBe('March 1, 50');
  });

  it('takes today in the service time zone', () => {
    expect(serviceToday(new Date('2026-12-09T23:30:00Z'))).toBe('2026-12-10');
  });
});
