import { chartScale } from './chart-scale';

describe('chartScale', () => {
  it.each([
    [0, 1, 2],
    [20, 1, 2],
    [325, 3, 6],
    [2990, 25, 50],
  ])('for a peak of %d minutes marks %d and %d hours', (peak, middleHours, topHours) => {
    expect(chartScale(peak)).toEqual({ middleHours, topHours, topMinutes: topHours * 60 });
  });

  it.each([1, 599, 60_001, 900_000])('fits a bar of %d minutes', (peak) => {
    expect(chartScale(peak).topMinutes).toBeGreaterThanOrEqual(peak);
  });
});
