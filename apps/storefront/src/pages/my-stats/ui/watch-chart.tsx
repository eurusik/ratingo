'use client';

import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { WatchStats } from '@/shared/api';
import { formatNumber, interpolate, useTranslation } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import { chartBars, longestBar, longestBarText, type ChartBar } from '../model/chart-bars';
import { chartScale } from '../model/chart-scale';
import { useBarPicking } from '../model/use-bar-picking';
import { showStatsPeriod } from '../model/use-stats-period';

export const CHART_CARD = 'flex flex-col gap-3 rounded-3xl bg-surface p-4 md:p-5';

export const CHART_READOUT = 'flex min-h-17 items-start justify-between gap-3 md:min-h-18';

export const CHART_PLOT = 'h-36 md:h-48';

const GRID_LINES = ['top-0', 'top-1/2', 'bottom-0'];

interface WatchChartProps {
  stats: WatchStats;
  picked: string | null;
  onPick: (key: string | null) => void;
}

interface ChartActionProps {
  mode: WatchStats['period']['mode'];
  picked: ChartBar | undefined;
  onPick: (key: string | null) => void;
}

function ChartAction({ mode, picked, onPick }: ChartActionProps) {
  const { dict } = useTranslation();
  if (!picked) return null;
  const isDay = mode === 'month';
  if (!isDay && !picked.hasViews) return null;
  const open = () => showStatsPeriod({ mode: mode === 'year' ? 'month' : 'year', at: picked.key });

  return (
    <Button
      size="sm"
      variant="secondary"
      className="min-h-tap shrink-0 rounded-full"
      onPress={isDay ? () => onPick(null) : open}
    >
      {isDay ? dict.stats.chart.wholeMonth : dict.stats.chart.open}
    </Button>
  );
}

function HourMarks({ middleHours, topHours }: { middleHours: number; topHours: number }) {
  const { dict, locale } = useTranslation();

  return (
    <div
      aria-hidden
      className={cn(
        'relative min-w-11 shrink-0 text-[11px] text-muted tabular-nums md:text-xs',
        CHART_PLOT,
      )}
    >
      <span className="block -translate-y-1/2 whitespace-nowrap">
        {interpolate(dict.stats.time.hours, { hours: formatNumber(locale, topHours) })}
      </span>
      <span className="absolute top-1/2 -translate-y-1/2">{formatNumber(locale, middleHours)}</span>
      <span className="absolute bottom-0 translate-y-1/2">0</span>
    </div>
  );
}

export function WatchChart({ stats, picked, onPick }: WatchChartProps) {
  const { dict, locale } = useTranslation();
  const { mode } = stats.period;
  const bars = chartBars(stats, dict.stats, locale);
  const longest = longestBar(bars);
  const selected = bars.find(({ key }) => key === picked);
  const { topMinutes, topHours, middleHours } = chartScale(longest?.minutes ?? 0);
  const reachable = selected ?? longest ?? bars.at(0);
  const nameAndTime = ({ name, time }: ChartBar) =>
    capitalizeFirst(interpolate(dict.stats.chart.bar, { name, time }), locale);
  const picking = useBarPicking({ keys: bars.map(({ key }) => key), picked, onPick });

  return (
    <section aria-labelledby="stats-chart" className={CHART_CARD}>
      <div className={CHART_READOUT}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 id="stats-chart" className="text-[13px] font-semibold text-muted md:text-sm">
            {dict.stats.chart.title[mode]}
          </h3>
          <p className="line-clamp-2 text-[15px] font-bold tabular-nums md:text-base">
            {selected ? nameAndTime(selected) : longestBarText(stats, longest, dict.stats)}
          </p>
          <p className="truncate text-[13px] text-muted tabular-nums md:text-sm">
            {(selected ?? longest)?.details}
          </p>
        </div>
        <ChartAction mode={mode} picked={selected} onPick={onPick} />
      </div>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <div className={cn('relative', CHART_PLOT)}>
            {GRID_LINES.map((position) => (
              <span
                key={position}
                aria-hidden
                className={cn('absolute inset-x-0 h-px bg-separator', position)}
              />
            ))}
            <ul
              {...picking}
              className="absolute inset-0 flex touch-pan-y items-stretch select-none [-webkit-touch-callout:none]"
            >
              {bars.map((bar) => (
                <li key={bar.key} className="flex min-w-0 flex-1">
                  <button
                    type="button"
                    tabIndex={bar === reachable ? 0 : -1}
                    aria-pressed={bar === selected}
                    aria-label={[nameAndTime(bar), bar.details].filter(Boolean).join(', ')}
                    onClick={() => onPick(bar === selected ? null : bar.key)}
                    className="flex flex-1 items-end justify-center rounded-sm outline-none hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus"
                  >
                    <span
                      className={cn(
                        'w-[calc(100%-3px)] max-w-6 rounded-t-[4px] bg-accent transition-opacity motion-reduce:transition-none',
                        bar.minutes > 0 && 'min-h-0.5',
                        selected && bar !== selected && 'opacity-40',
                      )}
                      style={{ height: `${(bar.minutes / topMinutes) * 100}%` }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <ul
            aria-hidden
            className="mt-1.5 flex h-4 text-[11px] text-muted tabular-nums md:text-xs"
          >
            {bars.map(({ key, tick }) => (
              <li
                key={key}
                className={cn(
                  'flex w-0 flex-1 justify-center whitespace-nowrap',
                  mode === 'year' && 'max-md:even:invisible',
                )}
              >
                {tick}
              </li>
            ))}
          </ul>
        </div>
        <HourMarks middleHours={middleHours} topHours={topHours} />
      </div>
    </section>
  );
}
