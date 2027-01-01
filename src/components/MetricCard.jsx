import React from 'react';
import { ExternalLink } from 'lucide-react';
import { formatRelativeTime } from '../utils/format.js';

export function MetricCard({
  label,
  value,
  subValue,
  valueClass = 'text-ink',
  icon: Icon,
  source,
  sourceUrl,
  fetchedAt,
  accentColor,
}) {
  return (
    <div className="panel p-4 flex flex-col justify-between gap-3 transition hover:border-slate-500/40">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {Icon && (
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-elevated text-muted"
            style={accentColor ? { color: accentColor, borderColor: `${accentColor}40`, backgroundColor: `${accentColor}14` } : undefined}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div>
        <div className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${valueClass}`}>
          {value ?? '—'}
        </div>
        {subValue && <div className="mt-1 text-xs text-muted">{subValue}</div>}
      </div>
      {(source || fetchedAt) && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/70 text-[11px] text-subtle">
          <span className="truncate">
            {sourceUrl ? (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-ink transition"
              >
                {source || 'Source'} <ExternalLink className="h-2.5 w-2.5" />
              </a>
            ) : (
              source
            )}
          </span>
          {fetchedAt && <span className="shrink-0 tabular-nums">{formatRelativeTime(fetchedAt)}</span>}
        </div>
      )}
    </div>
  );
}
