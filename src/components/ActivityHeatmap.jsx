import React, { useMemo } from 'react';

/**
 * Renders a compact 26-week GitHub-style activity heatmap from a
 * { 'YYYY-MM-DD': count } map provided by public platform APIs.
 */
export function ActivityHeatmap({ calendar = {}, color = '#3B82F6', label = 'Activity', weeks = 26 }) {
  const { grid, totalCount, activeDays } = useMemo(() => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const totalDays = weeks * 7;
    const endDow = today.getUTCDay();
    const start = new Date(today.getTime() - (totalDays - 1 + endDow) * 86400000);

    const cols = [];
    let total = 0;
    let active = 0;

    for (let w = 0; w < weeks + 1; w += 1) {
      const col = [];
      for (let d = 0; d < 7; d += 1) {
        const dt = new Date(start.getTime() + (w * 7 + d) * 86400000);
        if (dt > today) {
          col.push({ date: null, count: 0 });
          continue;
        }
        const key = dt.toISOString().slice(0, 10);
        const count = Number(calendar[key] || 0);
        total += count;
        if (count > 0) active += 1;
        col.push({ date: key, count });
      }
      cols.push(col);
    }
    return { grid: cols, totalCount: total, activeDays: active };
  }, [calendar, weeks]);

  const cellOpacity = (count) => {
    if (count <= 0) return 0;
    if (count === 1) return 0.3;
    if (count <= 3) return 0.55;
    if (count <= 6) return 0.78;
    return 1;
  };

  const hasData = Object.keys(calendar || {}).length > 0;

  if (!hasData) {
    return (
      <div className="rounded-lg border border-dashed border-line px-4 py-5 text-center text-xs text-subtle">
        Activity calendar data is not publicly available for this view.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular-nums">
          {totalCount.toLocaleString()} submissions · {activeDays} active days (last ~6 months)
        </span>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px]">
          {grid.map((col, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-[3px]">
              {col.map((cell, dIdx) => {
                if (!cell.date) {
                  return <div key={dIdx} className="h-[11px] w-[11px]" />;
                }
                const opacity = cellOpacity(cell.count);
                return (
                  <div
                    key={cell.date}
                    title={`${cell.date}: ${cell.count} submission${cell.count === 1 ? '' : 's'}`}
                    className="h-[11px] w-[11px] rounded-[2px] border border-line/60 transition hover:scale-125"
                    style={{
                      backgroundColor: opacity > 0 ? color : 'var(--bg-elevated)',
                      opacity: opacity > 0 ? opacity : 1,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
