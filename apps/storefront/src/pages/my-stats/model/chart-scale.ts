const MINUTES_PER_HOUR = 60;
const STEPS_ON_CHART = 2;
const STEP_HOURS = [1, 2, 3, 4, 5, 10, 20, 25, 30, 40, 50, 100, 200, 250, 500, 1000, 2000, 5000];

export interface ChartScale {
  middleHours: number;
  topHours: number;
  topMinutes: number;
}

export function chartScale(peakMinutes: number): ChartScale {
  const peakHours = peakMinutes / MINUTES_PER_HOUR;
  const middleHours =
    STEP_HOURS.find((step) => step * STEPS_ON_CHART >= peakHours) ??
    Math.ceil(peakHours / STEPS_ON_CHART);
  const topHours = middleHours * STEPS_ON_CHART;
  return { middleHours, topHours, topMinutes: topHours * MINUTES_PER_HOUR };
}
