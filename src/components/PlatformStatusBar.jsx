import React from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { PlatformBadge, StatusPill } from './Badge.jsx';
import { formatDate, formatRelativeTime } from '../utils/format.js';

export function PlatformStatusBar({ platformStatus = {}, onRefreshPlatform, refreshing }) {
  const platforms = ['codeforces', 'leetcode', 'codechef'];
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {platforms.map((pid) => {
        const info = platformStatus[pid];
        if (!info) return null;
        return (
          <div
            key={pid}
            className="panel px-3.5 py-2.5 flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <PlatformBadge platform={pid} showFull />
                <StatusPill status={info.overall} />
              </div>
              <button
                onClick={() => onRefreshPlatform?.(pid)}
                disabled={refreshing || info.configuredCount === 0}
                title={`Refresh ${info.name} only`}
                className="rounded-md p-1 text-muted hover:text-ink hover:bg-elevated transition disabled:opacity-40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-subtle">
              <a
                href={info.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 truncate hover:text-ink transition"
              >
                {info.source} <ExternalLink className="h-2.5 w-2.5 shrink-0" />
              </a>
              <span
                className="shrink-0 tabular-nums"
                title={info.lastFetchedAt ? formatDate(info.lastFetchedAt, { withTime: true }) : 'Not fetched yet'}
              >
                {info.lastFetchedAt ? formatRelativeTime(info.lastFetchedAt) : 'Not fetched'}
              </span>
            </div>
            {info.errors?.length > 0 && (
              <p className="text-[11px] text-rose-400 truncate" title={info.errors.map((e) => `${e.handle}: ${e.message}`).join('\n')}>
                {info.errors.length} issue{info.errors.length > 1 ? 's' : ''}: {info.errors[0].handle} ({info.errors[0].code})
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
