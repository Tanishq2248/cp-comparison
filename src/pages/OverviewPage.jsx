import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import {
  Download,
  ArrowUpDown,
  ExternalLink,
  Info,
  Sparkles,
  Users,
  Trophy,
  Flame,
  Target,
  Activity,
} from 'lucide-react';
import { PlatformBadge, StatusPill } from '../components/Badge.jsx';
import { ActivityHeatmap } from '../components/ActivityHeatmap.jsx';
import {
  PLATFORM_META,
  PARTICIPANT_COLORS,
  formatNumber,
  formatDelta,
  formatDate,
  formatRelativeTime,
  ratingColorClass,
  exportToCsv,
} from '../utils/format.js';

export function OverviewPage({
  data,
  onOpenProfiles,
  onLoadSample,
  onSelectParticipantForAnalysis,
  onRefreshAll,
  refreshing,
}) {
  const [platformFilter, setPlatformFilter] = useState('all'); // all | codeforces | leetcode | codechef
  const [chartPlatform, setChartPlatform] = useState('codeforces');
  const [sortBy, setSortBy] = useState('summaryScore'); // summaryScore | cfRating | lcRating | ccRating | cfSolved | lcSolved | ccSolved
  const [sortDir, setSortDir] = useState('desc');
  const [showFormula, setShowFormula] = useState(false);
  const [selectedCompetitors, setSelectedCompetitors] = useState('all'); // all | participant id
  const [dateRange, setDateRange] = useState('all'); // all | 90d | 180d | 365d

  const participants = data?.participants || [];
  const hasAnyHandle = participants.some((p) =>
    Object.values(p.handles || {}).some((h) => Boolean(h?.trim()))
  );

  const visibleParticipants = useMemo(() => {
    if (selectedCompetitors === 'all') return participants;
    return participants.filter((p) => p.isMe || p.id === selectedCompetitors);
  }, [participants, selectedCompetitors]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const leaderboardRows = useMemo(() => {
    const getVal = (p, key) => {
      switch (key) {
        case 'summaryScore': return p.summaryScore?.overall ?? -1;
        case 'cfRating': return p.platforms?.codeforces?.data?.rating ?? -1;
        case 'lcRating': return p.platforms?.leetcode?.data?.rating ?? -1;
        case 'ccRating': return p.platforms?.codechef?.data?.rating ?? -1;
        case 'cfSolved': return p.platforms?.codeforces?.data?.problems?.solved ?? -1;
        case 'lcSolved': return p.platforms?.leetcode?.data?.problems?.solved ?? -1;
        case 'ccSolved': return p.platforms?.codechef?.data?.problems?.solved ?? -1;
        default: return -1;
      }
    };
    return [...visibleParticipants].sort((a, b) => {
      const va = getVal(a, sortBy);
      const vb = getVal(b, sortBy);
      return sortDir === 'desc' ? vb - va : va - vb;
    });
  }, [visibleParticipants, sortBy, sortDir]);

  // Rating history merged chart data for selected chartPlatform
  const ratingChartData = useMemo(() => {
    const cutoffMs = dateRange === 'all'
      ? 0
      : Date.now() - Number(dateRange.replace('d', '')) * 86400000;
    const byDate = new Map();

    for (const p of visibleParticipants) {
      const contests = p.platforms?.[chartPlatform]?.data?.contests || [];
      for (const c of contests) {
        if (!c.date || typeof c.newRating !== 'number') continue;
        const ts = Date.parse(c.date);
        if (ts < cutoffMs) continue;
        const day = c.date.slice(0, 10);
        const existing = byDate.get(day) || { date: day, ts };
        existing[p.id] = c.newRating;
        byDate.set(day, existing);
      }
    }

    return Array.from(byDate.values()).sort((a, b) => a.ts - b.ts);
  }, [visibleParticipants, chartPlatform, dateRange]);

  // Combined recent 12-month monthly activity bar chart across visible participants
  const activityBarData = useMemo(() => {
    const months = new Map();
    const platformsToSum = platformFilter === 'all'
      ? ['codeforces', 'leetcode', 'codechef']
      : [platformFilter];

    for (const p of visibleParticipants) {
      for (const pid of platformsToSum) {
        const cal = p.platforms?.[pid]?.data?.activityCalendar || {};
        for (const [dateStr, count] of Object.entries(cal)) {
          const month = dateStr.slice(0, 7);
          const entry = months.get(month) || { month };
          entry[p.id] = (entry[p.id] || 0) + Number(count || 0);
          months.set(month, entry);
        }
      }
    }
    return Array.from(months.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);
  }, [visibleParticipants, platformFilter]);

  const handleExportLeaderboard = () => {
    const headers = [
      'Participant',
      'Role',
      'Summary Score (0-100)',
      'CF Handle', 'CF Rating', 'CF Max Rating', 'CF Title', 'CF Solved (Sampled)', 'CF Contests',
      'LC Handle', 'LC Rating', 'LC Max Rating', 'LC Global Problem Rank', 'LC Global Contest Rank', 'LC Solved', 'LC Contests',
      'CC Handle', 'CC Rating', 'CC Max Rating', 'CC Stars', 'CC Global Rank', 'CC Country Rank', 'CC Solved', 'CC Contests',
    ];
    const rows = leaderboardRows.map((p) => {
      const cf = p.platforms?.codeforces?.data;
      const lc = p.platforms?.leetcode?.data;
      const cc = p.platforms?.codechef?.data;
      return [
        p.name,
        p.isMe ? 'Me' : 'Competitor',
        p.summaryScore?.overall ?? '',
        p.handles?.codeforces || '', cf?.rating ?? '', cf?.maxRating ?? '', cf?.rankTitle || '', cf?.problems?.solved ?? '', cf?.contestsAttended ?? '',
        p.handles?.leetcode || '', lc?.rating ?? '', lc?.maxRating ?? '', lc?.ranks?.globalRank ?? '', lc?.ranks?.contestGlobalRank ?? '', lc?.problems?.solved ?? '', lc?.contestsAttended ?? '',
        p.handles?.codechef || '', cc?.rating ?? '', cc?.maxRating ?? '', cc?.tier || '', cc?.ranks?.globalRank ?? '', cc?.ranks?.countryRank ?? '', cc?.problems?.solved ?? '', cc?.contestsAttended ?? '',
      ];
    });
    exportToCsv('cp-comparison-leaderboard.csv', headers, rows);
  };

  if (!hasAnyHandle) {
    return (
      <div className="panel p-8 sm:p-10 text-center max-w-2xl mx-auto mt-6">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 border border-accent/30 text-accent">
          <Trophy className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-ink">
          Welcome to Competitive Programming Comparison
        </h2>
        <p className="mt-2 text-sm text-muted leading-relaxed">
          Enter your public handles and competitors across <strong className="text-amber-400">LeetCode</strong>,{' '}
          <strong className="text-orange-400">CodeChef</strong>, and <strong className="text-blue-400">Codeforces</strong>{' '}
          to fetch live stats, rating histories, contest comparisons, and public submission logs.
        </p>
        <p className="mt-2 text-xs text-subtle">
          No passwords needed. No fabricated numbers — every metric comes straight from public endpoints.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button onClick={onOpenProfiles} className="btn-primary">
            <Users className="h-4 w-4" /> Configure My Handles & Competitors
          </button>
          <button onClick={onLoadSample} disabled={refreshing} className="btn-secondary">
            <Sparkles className="h-4 w-4 text-amber-400" /> Load Sample Public Profiles
          </button>
        </div>
      </div>
    );
  }

  const platformsToDisplay = platformFilter === 'all'
    ? ['codeforces', 'leetcode', 'codechef']
    : [platformFilter];

  return (
    <div className="space-y-5">
      {/* Sample Banner */}
      {data?.isSample && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              Viewing <strong>live public data for sample handles</strong>. Replace them with your own accounts and competitors anytime.
            </span>
          </div>
          <button onClick={onOpenProfiles} className="btn-secondary text-xs py-1 px-2.5">
            Replace with My Handles
          </button>
        </div>
      )}

      {/* Global Overview Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="select-field text-xs"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            aria-label="Filter platform"
          >
            <option value="all">All Platforms</option>
            <option value="codeforces">Codeforces</option>
            <option value="leetcode">LeetCode</option>
            <option value="codechef">CodeChef</option>
          </select>
          <select
            className="select-field text-xs"
            value={selectedCompetitors}
            onChange={(e) => setSelectedCompetitors(e.target.value)}
            aria-label="Filter competitor"
          >
            <option value="all">Me + All Competitors ({participants.length})</option>
            {participants.filter((p) => !p.isMe).map((c) => (
              <option key={c.id} value={c.id}>Me vs {c.name}</option>
            ))}
          </select>
          <select
            className="select-field text-xs"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            aria-label="Date range"
          >
            <option value="all">All Time</option>
            <option value="365d">Last 12 Months</option>
            <option value="180d">Last 6 Months</option>
            <option value="90d">Last 90 Days</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => setShowFormula((s) => !s)} className="btn-secondary text-xs py-1.5 px-2.5">
            <Info className="h-3.5 w-3.5" /> Score Formula
          </button>
          <button onClick={handleExportLeaderboard} className="btn-secondary text-xs py-1.5 px-2.5">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Optional Summary Score Formula Drawer */}
      {showFormula && (
        <div className="panel p-4 text-xs space-y-2 border-accent/30 bg-accent/5">
          <div className="font-semibold text-ink">
            How the optional Overall Summary Score (0–100) is calculated
          </div>
          <p className="text-muted leading-relaxed">
            Because LeetCode, CodeChef, and Codeforces use completely different rating scales and rank pools, portal ranks are
            <strong> always displayed separately</strong>. For quick sorting only, the Summary Score normalizes each available platform independently:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px]">
            <div className="rounded-lg bg-canvas border border-line p-2.5">
              <div className="text-muted">Rating (55% weight)</div>
              <div className="text-ink mt-0.5">CF / 3500 · LC / 3200 · CC / 3000</div>
            </div>
            <div className="rounded-lg bg-canvas border border-line p-2.5">
              <div className="text-muted">Problems Solved (25% weight)</div>
              <div className="text-ink mt-0.5">CF / 600* · LC / 1500 · CC / 1000</div>
            </div>
            <div className="rounded-lg bg-canvas border border-line p-2.5">
              <div className="text-muted">Contests Attended (20% weight)</div>
              <div className="text-ink mt-0.5">contests / 60 (capped at 100)</div>
            </div>
          </div>
          <p className="text-[11px] text-subtle">
            Missing metrics re-normalize weights over available components. *Codeforces solved counts are computed from the latest 1,000 public submissions.
          </p>
        </div>
      )}

      {/* Sortable Comparison Leaderboard */}
      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div>
            <h2 className="text-sm font-semibold text-ink">Comparison Leaderboard</h2>
            <p className="text-[11px] text-subtle">
              Platform ranks are strictly separate and never treated as equivalent. Click a name for full Account Analysis.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-elevated/60 border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-4 py-2.5 font-semibold sticky left-0 bg-elevated/95 z-10">Participant</th>
                <th className="px-3 py-2.5 font-semibold">
                  <button onClick={() => toggleSort('summaryScore')} className="inline-flex items-center gap-1 hover:text-ink">
                    Score* <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                {(platformFilter === 'all' || platformFilter === 'codeforces') && (
                  <>
                    <th className="px-3 py-2.5 font-semibold text-blue-400">
                      <button onClick={() => toggleSort('cfRating')} className="inline-flex items-center gap-1">
                        CF Rating <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-blue-400/80">
                      <button onClick={() => toggleSort('cfSolved')} className="inline-flex items-center gap-1">
                        CF Solved <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </>
                )}
                {(platformFilter === 'all' || platformFilter === 'leetcode') && (
                  <>
                    <th className="px-3 py-2.5 font-semibold text-amber-400">
                      <button onClick={() => toggleSort('lcRating')} className="inline-flex items-center gap-1">
                        LC Rating <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-amber-400/80">
                      <button onClick={() => toggleSort('lcSolved')} className="inline-flex items-center gap-1">
                        LC Solved <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </>
                )}
                {(platformFilter === 'all' || platformFilter === 'codechef') && (
                  <>
                    <th className="px-3 py-2.5 font-semibold text-orange-400">
                      <button onClick={() => toggleSort('ccRating')} className="inline-flex items-center gap-1">
                        CC Rating <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-orange-400/80">
                      <button onClick={() => toggleSort('ccSolved')} className="inline-flex items-center gap-1">
                        CC Solved <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {leaderboardRows.map((p) => {
                const cf = p.platforms?.codeforces?.data;
                const lc = p.platforms?.leetcode?.data;
                const cc = p.platforms?.codechef?.data;
                return (
                  <tr key={p.id} className="hover:bg-elevated/35 transition">
                    <td className="px-4 py-3 sticky left-0 bg-surface z-10 whitespace-nowrap">
                      <button
                        onClick={() => onSelectParticipantForAnalysis(p.id)}
                        className="text-left group"
                      >
                        <div className="font-medium text-ink group-hover:text-accent transition flex items-center gap-1.5">
                          {p.name}
                          {p.isMe && (
                            <span className="rounded bg-accent/15 border border-accent/30 px-1.5 py-0 text-[10px] font-semibold text-accent">
                              ME
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-subtle">
                          {p.summaryScore?.platformsIncluded || 0}/3 platforms available
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {p.summaryScore?.overall !== null && p.summaryScore?.overall !== undefined
                        ? `${p.summaryScore.overall}`
                        : '—'}
                    </td>
                    {(platformFilter === 'all' || platformFilter === 'codeforces') && (
                      <>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {cf ? (
                            <div>
                              <div className={`font-mono font-semibold tabular-nums ${ratingColorClass('codeforces', cf.rating)}`}>
                                {formatNumber(cf.rating)}
                              </div>
                              <div className="text-[10px] text-subtle">
                                {cf.rankTitle} · {cf.division}
                              </div>
                            </div>
                          ) : (
                            <StatusPill status={p.platforms?.codeforces?.status || 'unconfigured'} />
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums whitespace-nowrap">
                          {cf?.problems?.solved !== null && cf?.problems?.solved !== undefined ? (
                            <div>
                              <div className="text-ink">{formatNumber(cf.problems.solved)}</div>
                              <div className="text-[10px] text-subtle">of {formatNumber(cf.problems.attempted)} att.*</div>
                            </div>
                          ) : '—'}
                        </td>
                      </>
                    )}
                    {(platformFilter === 'all' || platformFilter === 'leetcode') && (
                      <>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {lc ? (
                            <div>
                              <div className={`font-mono font-semibold tabular-nums ${ratingColorClass('leetcode', lc.rating)}`}>
                                {formatNumber(lc.rating)}
                              </div>
                              <div className="text-[10px] text-subtle">
                                {lc.rankTitle} · {lc.ranks?.contestGlobalRank ? `Contest #${formatNumber(lc.ranks.contestGlobalRank)}` : 'No contest rank'}
                              </div>
                            </div>
                          ) : (
                            <StatusPill status={p.platforms?.leetcode?.status || 'unconfigured'} />
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums whitespace-nowrap">
                          {lc?.problems?.solved !== null && lc?.problems?.solved !== undefined ? (
                            <div>
                              <div className="text-ink">{formatNumber(lc.problems.solved)}</div>
                              <div className="text-[10px] text-subtle">
                                E:{lc.problems.difficulty?.easy ?? '—'} M:{lc.problems.difficulty?.medium ?? '—'} H:{lc.problems.difficulty?.hard ?? '—'}
                              </div>
                            </div>
                          ) : '—'}
                        </td>
                      </>
                    )}
                    {(platformFilter === 'all' || platformFilter === 'codechef') && (
                      <>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {cc ? (
                            <div>
                              <div className={`font-mono font-semibold tabular-nums ${ratingColorClass('codechef', cc.rating)}`}>
                                {formatNumber(cc.rating)}
                              </div>
                              <div className="text-[10px] text-subtle">
                                {cc.rankTitle} · {cc.ranks?.globalRank ? `Global #${formatNumber(cc.ranks.globalRank)}` : 'No global rank'}
                              </div>
                            </div>
                          ) : (
                            <StatusPill status={p.platforms?.codechef?.status || 'unconfigured'} />
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono tabular-nums whitespace-nowrap">
                          {cc?.problems?.solved !== null && cc?.problems?.solved !== undefined
                            ? formatNumber(cc.problems.solved)
                            : '—'}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per-Participant Detailed Portal Summary Cards */}
      <section className="space-y-4">
        {visibleParticipants.map((p) => (
          <div key={p.id} className="panel p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-semibold text-ink">{p.name}</h3>
                {p.isMe && (
                  <span className="rounded-full bg-accent/15 border border-accent/30 px-2 py-0.5 text-[10px] font-semibold text-accent">
                    ME
                  </span>
                )}
              </div>
              <button
                onClick={() => onSelectParticipantForAnalysis(p.id)}
                className="text-xs font-medium text-accent hover:underline"
              >
                Open Detailed Analysis →
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {platformsToDisplay.map((pid) => {
                const res = p.platforms?.[pid];
                const d = res?.data;
                const lastContest = d?.contests?.length ? d.contests[d.contests.length - 1] : null;
                const lastSub = d?.recentSubmissions?.[0] || null;

                return (
                  <div key={pid} className="rounded-xl border border-line bg-canvas/60 p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <PlatformBadge platform={pid} showFull />
                          {res?.handle && (
                            <a
                              href={d?.profileUrl || res.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-xs text-muted hover:text-ink inline-flex items-center gap-1 truncate"
                            >
                              {res.handle} <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          )}
                        </div>
                        <StatusPill status={res?.status || 'unconfigured'} />
                      </div>

                      {!d ? (
                        <div className="py-4 text-xs text-subtle space-y-1">
                          {res?.status === 'unconfigured' ? (
                            <p>No {PLATFORM_META[pid].name} handle configured.</p>
                          ) : (
                            <>
                              <p className="text-rose-400 font-medium">
                                {res?.error?.message || `Unable to load ${PLATFORM_META[pid].name} data.`}
                              </p>
                              <p>Other platforms remain unaffected.</p>
                            </>
                          )}
                        </div>
                      ) : (
                        <>
                          {res.stale && (
                            <div className="rounded-md bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[11px] text-amber-300">
                              Showing cached snapshot ({res.error?.message || 'live refresh failed'}).
                            </div>
                          )}

                          <div className="flex items-end justify-between gap-2">
                            <div>
                              <div className="text-[11px] text-muted">Current Rating</div>
                              <div className={`font-mono text-2xl font-bold tabular-nums ${ratingColorClass(pid, d.rating)}`}>
                                {formatNumber(d.rating)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-xs font-semibold text-ink">{d.rankTitle || 'Unrated'}</div>
                              <div className="text-[11px] text-subtle">
                                Peak: <span className="font-mono text-muted">{formatNumber(d.maxRating)}</span>
                                {d.division ? ` · ${d.division}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="rounded-lg bg-elevated/60 px-2.5 py-2">
                              <div className="text-subtle">
                                {pid === 'codeforces' ? 'Best Contest Rank' : pid === 'leetcode' ? 'Global Problem Rank' : 'Global Rank'}
                              </div>
                              <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                                {pid === 'codeforces'
                                  ? (d.ranks?.bestContestRank ? `#${formatNumber(d.ranks.bestContestRank)}` : '—')
                                  : (d.ranks?.globalRank
                                    ? `#${formatNumber(d.ranks.globalRank)}`
                                    : (d.ranks?.globalRankStatus || 'Unavailable'))}
                              </div>
                            </div>
                            <div className="rounded-lg bg-elevated/60 px-2.5 py-2">
                              <div className="text-subtle">
                                {pid === 'codechef' ? 'Country Rank' : pid === 'leetcode' ? 'Global Contest Rank' : 'Contests Attended'}
                              </div>
                              <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                                {pid === 'codechef'
                                  ? (d.ranks?.countryRank
                                    ? `#${formatNumber(d.ranks.countryRank)}`
                                    : (d.ranks?.countryRankStatus || 'Unavailable'))
                                  : pid === 'leetcode'
                                    ? (d.ranks?.contestGlobalRank ? `#${formatNumber(d.ranks.contestGlobalRank)}` : '—')
                                    : formatNumber(d.contestsAttended)}
                              </div>
                            </div>
                            <div className="rounded-lg bg-elevated/60 px-2.5 py-2">
                              <div className="text-subtle">Problems Solved</div>
                              <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                                {formatNumber(d.problems?.solved)}
                                {pid === 'codeforces' && d.problems?.attempted ? ` / ${formatNumber(d.problems.attempted)}` : ''}
                              </div>
                            </div>
                            <div className="rounded-lg bg-elevated/60 px-2.5 py-2">
                              <div className="text-subtle flex items-center gap-1">
                                <Flame className="h-3 w-3 text-amber-400" /> Streak / Active
                              </div>
                              <div className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                                {(d.streaks?.currentStreak ?? d.streaks?.reportedStreak ?? d.streaks?.maxStreak) !== null
                                  ? `${d.streaks.currentStreak ?? d.streaks.reportedStreak ?? d.streaks.maxStreak}d`
                                  : 'Unavailable'}
                                {d.streaks?.activeDays ? ` · ${d.streaks.activeDays}d` : ''}
                              </div>
                            </div>
                          </div>

                          {/* Difficulty bar when available */}
                          {d.problems?.difficulty && (
                            <div className="space-y-1 text-[11px]">
                              <div className="flex justify-between text-subtle">
                                <span>Difficulty breakdown</span>
                                <span className="font-mono">
                                  E:{d.problems.difficulty.easy ?? 0} · M:{d.problems.difficulty.medium ?? 0} · H:{d.problems.difficulty.hard ?? 0}
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full overflow-hidden flex bg-elevated">
                                {(() => {
                                  const e = d.problems.difficulty.easy || 0;
                                  const m = d.problems.difficulty.medium || 0;
                                  const h = d.problems.difficulty.hard || 0;
                                  const total = e + m + h || 1;
                                  return (
                                    <>
                                      <div className="bg-emerald-500" style={{ width: `${(e / total) * 100}%` }} />
                                      <div className="bg-amber-500" style={{ width: `${(m / total) * 100}%` }} />
                                      <div className="bg-rose-500" style={{ width: `${(h / total) * 100}%` }} />
                                    </>
                                  );
                                })()}
                              </div>
                            </div>
                          )}

                          {/* Latest contest & submission */}
                          <div className="space-y-1 text-[11px] text-muted border-t border-line/60 pt-2">
                            {lastContest && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate">Latest: {lastContest.name}</span>
                                <span className={`font-mono shrink-0 ${lastContest.delta > 0 ? 'text-emerald-400' : lastContest.delta < 0 ? 'text-rose-400' : 'text-subtle'}`}>
                                  {lastContest.rank ? `#${lastContest.rank}` : '—'} ({formatDelta(lastContest.delta)})
                                </span>
                              </div>
                            )}
                            {lastSub && (
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate">Recent sub: {lastSub.problemName}</span>
                                <span className="font-mono shrink-0 text-subtle">{lastSub.verdict} · {formatDate(lastSub.timestamp)}</span>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/60 text-[10px] text-subtle">
                      <span className="truncate">{res?.source}</span>
                      <span className="shrink-0 tabular-nums">{res?.fetchedAt ? formatRelativeTime(res.fetchedAt) : '—'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {/* Rating History Chart & Activity Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Target className="h-4 w-4 text-accent" /> Rating History
              </h2>
              <p className="text-[11px] text-subtle">Separate chart per portal so rating scales are never mixed.</p>
            </div>
            <div className="flex rounded-lg border border-line bg-canvas p-0.5 text-xs">
              {['codeforces', 'leetcode', 'codechef'].map((pid) => (
                <button
                  key={pid}
                  onClick={() => setChartPlatform(pid)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    chartPlatform === pid ? 'bg-elevated text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {PLATFORM_META[pid].short}
                </button>
              ))}
            </div>
          </div>

          {ratingChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-subtle border border-dashed border-line rounded-lg">
              No {PLATFORM_META[chartPlatform].name} rating history available in the selected range.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ratingChartData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} minTickGap={30} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} domain={['auto', 'auto']} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-line)',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {visibleParticipants.map((p, idx) => (
                    <Line
                      key={p.id}
                      type="monotone"
                      dataKey={p.id}
                      name={p.name}
                      stroke={PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length]}
                      strokeWidth={p.isMe ? 2.5 : 1.8}
                      dot={false}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="panel p-4 sm:p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" /> Monthly Submission Activity
            </h2>
            <p className="text-[11px] text-subtle">
              Aggregated from public calendars and fetched submissions (availability varies by platform).
            </p>
          </div>
          {activityBarData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-subtle border border-dashed border-line rounded-lg">
              No activity calendar data returned for the selected filters.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityBarData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-line)',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {visibleParticipants.map((p, idx) => (
                    <Bar
                      key={p.id}
                      dataKey={p.id}
                      name={p.name}
                      fill={PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length]}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* My Activity Heatmaps */}
      {participants[0] && (
        <section className="panel p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">{participants[0].name} — Public Activity Heatmaps</h2>
              <p className="text-[11px] text-subtle">Rendered separately per platform using available public submission dates.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {['codeforces', 'leetcode', 'codechef'].map((pid) => (
              <ActivityHeatmap
                key={pid}
                label={PLATFORM_META[pid].name}
                color={PLATFORM_META[pid].color}
                calendar={participants[0].platforms?.[pid]?.data?.activityCalendar || {}}
                weeks={20}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
