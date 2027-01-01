export const PLATFORM_META = {
  codeforces: { id: 'codeforces', name: 'Codeforces', short: 'CF', color: '#3B82F6', bg: 'bg-blue-500/12', text: 'text-blue-400', border: 'border-blue-500/30' },
  leetcode: { id: 'leetcode', name: 'LeetCode', short: 'LC', color: '#EAB308', bg: 'bg-amber-500/12', text: 'text-amber-400', border: 'border-amber-500/30' },
  codechef: { id: 'codechef', name: 'CodeChef', short: 'CC', color: '#D97757', bg: 'bg-orange-500/12', text: 'text-orange-400', border: 'border-orange-500/30' },
};

export const PARTICIPANT_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#06B6D4',
  '#F97316',
  '#EF4444',
];

export function formatNumber(val, fallback = '—') {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return val.toLocaleString();
}

export function formatDelta(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return val > 0 ? `+${val}` : `${val}`;
}

export function formatDate(iso, { withTime = false } = {}) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function formatRelativeTime(iso) {
  if (!iso) return 'Never';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return '—';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function ratingColorClass(platform, rating) {
  if (typeof rating !== 'number') return 'text-subtle';
  if (platform === 'codeforces') {
    if (rating >= 2400) return 'text-red-500';
    if (rating >= 2100) return 'text-orange-400';
    if (rating >= 1900) return 'text-violet-400';
    if (rating >= 1600) return 'text-blue-400';
    if (rating >= 1400) return 'text-cyan-400';
    if (rating >= 1200) return 'text-emerald-400';
    return 'text-slate-400';
  }
  if (platform === 'leetcode') {
    if (rating >= 2200) return 'text-rose-400';
    if (rating >= 1850) return 'text-amber-400';
    return 'text-emerald-400';
  }
  if (platform === 'codechef') {
    if (rating >= 2500) return 'text-red-400';
    if (rating >= 2200) return 'text-orange-400';
    if (rating >= 2000) return 'text-amber-400';
    if (rating >= 1800) return 'text-violet-400';
    if (rating >= 1600) return 'text-blue-400';
    if (rating >= 1400) return 'text-emerald-400';
    return 'text-slate-400';
  }
  return 'text-ink';
}

export function verdictBadgeClass(verdict) {
  if (verdict === 'AC') return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  if (verdict === 'WA') return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  if (verdict === 'TLE' || verdict === 'MLE' || verdict === 'ILE') return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  if (verdict === 'RE' || verdict === 'CE' || verdict === 'HACKED') return 'bg-purple-500/15 text-purple-400 border-purple-500/30';
  return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
}

export function exportToCsv(filename, headers, rows) {
  const escapeCell = (v) => {
    if (v === null || v === undefined) return '';
    const str = String(v);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
