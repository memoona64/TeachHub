import { useEffect, useMemo, useRef } from 'react';
import { Card } from './ui';

const DAY_MS = 24 * 60 * 60 * 1000;
const CELL_SIZE = 12;
const CELL_GAP = 3;
const WEEK_COUNT = 53;
const DAY_COUNT = WEEK_COUNT * 7;

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function getLevel(count) {
  if (!count) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

function getCellColor(level) {
  if (level === 0) return 'var(--surface-subtle)';
  return `color-mix(in srgb, var(--accent) ${level * 25}%, transparent)`;
}

function getActivityDescription(count, date) {
  const formattedDate = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${count} contribution${count === 1 ? '' : 's'} on ${formattedDate}`;
}

export default function ActivityGraph({ total, days }) {
  const scrollRef = useRef(null);
  const countByDate = useMemo(
    () => new Map(days.map((day) => [day.date, day.count])),
    [days]
  );
  const gridDays = useMemo(() => {
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const firstActivityDay = todayUtc - 364 * DAY_MS;
    const firstGridDay =
      firstActivityDay - new Date(firstActivityDay).getUTCDay() * DAY_MS;

    return Array.from(
      { length: DAY_COUNT },
      (_, index) => new Date(firstGridDay + index * DAY_MS)
    );
  }, []);
  const months = useMemo(() => {
    const seenWeeks = new Set();
    return gridDays.reduce((labels, date, index) => {
      if (date.getUTCDate() !== 1) return labels;
      const week = Math.floor(index / 7);
      if (seenWeeks.has(week)) return labels;
      seenWeeks.add(week);
      labels.push({
        label: date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
        week,
      });
      return labels;
    }, []);
  }, [gridDays]);

  useEffect(() => {
    const graph = scrollRef.current;
    if (graph && graph.scrollWidth > graph.clientWidth) {
      graph.scrollLeft = graph.scrollWidth;
    }
  }, []);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2>Activity</h2>
        <p className="text-sm text-[var(--muted)]">
          {total} contributions in the last year
        </p>
      </div>

      <div
        ref={scrollRef}
        className="overflow-x-auto pb-2"
        role="img"
        aria-label={`Contribution graph showing ${total} contributions in the last year.`}
      >
        <div className="w-max">
          <div className="flex gap-2">
            <div className="w-7 shrink-0" aria-hidden="true" />
            <div
              className="grid text-[11px] leading-none text-[var(--muted)]"
              style={{
                gridTemplateColumns: `repeat(${WEEK_COUNT}, ${CELL_SIZE}px)`,
                columnGap: `${CELL_GAP}px`,
              }}
              aria-hidden="true"
            >
              {months.map(({ label, week }) => (
                <span key={`${label}-${week}`} style={{ gridColumn: week + 1 }}>
                  {label}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-1 flex gap-2">
            <div
              className="grid w-7 shrink-0 text-[10px] leading-none text-[var(--muted)]"
              style={{
                gridTemplateRows: `repeat(7, ${CELL_SIZE}px)`,
                rowGap: `${CELL_GAP}px`,
              }}
              aria-hidden="true"
            >
              <span />
              <span>Mon</span>
              <span />
              <span>Wed</span>
              <span />
              <span>Fri</span>
              <span />
            </div>

            <div
              className="grid grid-flow-col grid-rows-7"
              style={{
                gridTemplateColumns: `repeat(${WEEK_COUNT}, ${CELL_SIZE}px)`,
                gridTemplateRows: `repeat(7, ${CELL_SIZE}px)`,
                gap: `${CELL_GAP}px`,
              }}
            >
              {gridDays.map((date) => {
                const key = dateKey(date);
                const count = countByDate.get(key) || 0;
                const level = getLevel(count);
                const description = getActivityDescription(count, date);

                return (
                  <span
                    key={key}
                    title={description}
                    aria-label={description}
                    className="rounded-[2px] border"
                    style={{
                      width: CELL_SIZE,
                      height: CELL_SIZE,
                      backgroundColor: getCellColor(level),
                      borderColor: level ? 'transparent' : 'var(--border)',
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div
        className="flex items-center justify-end gap-1.5 text-[11px] text-[var(--muted)]"
        aria-hidden="true"
      >
        <span>Less</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className="rounded-[2px] border"
            style={{
              width: CELL_SIZE,
              height: CELL_SIZE,
              backgroundColor: getCellColor(level),
              borderColor: level ? 'transparent' : 'var(--border)',
            }}
          />
        ))}
        <span>More</span>
      </div>
    </Card>
  );
}
