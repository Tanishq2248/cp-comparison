import React from 'react';
import { PLATFORM_META, verdictBadgeClass } from '../utils/format.js';

export function PlatformBadge({ platform, showFull = false }) {
  const meta = PLATFORM_META[platform] || { name: platform, short: platform, color: '#64748B' };
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide"
      style={{
        color: meta.color,
        backgroundColor: `${meta.color}18`,
        borderColor: `${meta.color}40`,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {showFull ? meta.name : meta.short}
    </span>
  );
}

export function VerdictBadge({ verdict }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${verdictBadgeClass(verdict)}`}>
      {verdict || '—'}
    </span>
  );
}

export function StatusPill({ status }) {
  const styles = {
    ok: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30',
    stale: 'bg-amber-500/12 text-amber-400 border-amber-500/30',
    partial: 'bg-amber-500/12 text-amber-400 border-amber-500/30',
    rate_limited: 'bg-orange-500/12 text-orange-400 border-orange-500/30',
    blocked: 'bg-rose-500/12 text-rose-400 border-rose-500/30',
    not_found: 'bg-rose-500/12 text-rose-400 border-rose-500/30',
    error: 'bg-rose-500/12 text-rose-400 border-rose-500/30',
    pending: 'bg-blue-500/12 text-blue-400 border-blue-500/30',
    unconfigured: 'bg-slate-500/12 text-slate-400 border-slate-500/30',
  };
  const labels = {
    ok: 'Live / Cached',
    stale: 'Stale Cache',
    partial: 'Partial',
    rate_limited: 'Rate Limited',
    blocked: 'Blocked',
    not_found: 'Not Found',
    error: 'Error',
    pending: 'Pending',
    unconfigured: 'Not Set',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles[status] || styles.unconfigured}`}>
      {labels[status] || status}
    </span>
  );
}
