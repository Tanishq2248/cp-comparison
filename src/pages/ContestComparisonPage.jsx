import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Download,
  ExternalLink,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Loader2,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { PlatformBadge } from '../components/Badge.jsx';
import { api } from '../api.js';
import {
  PLATFORM_META,
  formatNumber,
  formatDelta,
  formatDate,
  formatDuration,
  exportToCsv,
} from '../utils/format.js';

export function ContestComparisonPage({ data }) {
  const participants = data?.participants || [];
  const allContests = data?.contests || [];

  const [platformFilter, setPlatformFilter] = useState('all');
  const [participantFilter, setParticipantFilter] = useState('all');
  const [sharedOnly, setSharedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [problemFilter, setProblemFilter] = useState('');
  const [solvedStatus, setSolvedStatus] = useState('all'); // all | solved | unsolved

  const [expandedKey, setExpandedKey] = useState(null);
  const [standingsMap, setStandingsMap] = useState({});
  const [loadingKey, setLoadingKey] = useState(null);
  const [standingsError, setStandingsError] = useState({});
  const [limit, setLimit] = useState(40);

  const filteredContests = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00Z`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59Z`) : null;

    return allContests.filter((c) => {
      if (platformFilter !== 'all' && c.platform !== platformFilter) return false;
      if (sharedOnly && c.sharedCount < 2) return false;
      if (participantFilter !== 'all' && !c.participants?.[participantFilter]) return false;
      if (q && !c.name.toLowerCase().includes(q) && !String(c.contestId).toLowerCase().includes(q)) return false;
      if (fromMs !== null && c.date && Date.parse(c.date) < fromMs) return false;
      if (toMs !== null && c.date && Date.parse(c.date) > toMs) return false;
      return true;
    });
  }, [allContests, platformFilter, participantFilter, sharedOnly, search, dateFrom, dateTo]);

  const visibleContests = filteredContests.slice(0, limit);

  const loadCodeforcesStandings = async (contest, { refresh = false } = {}) => {
    setLoadingKey(contest.key);
    setStandingsError((prev) => ({ ...prev, [contest.key]: null }));
    try {
      const result = await api.getCodeforcesStandingsForParticipants(contest.contestId, participants, { refresh });
      setStandingsMap((prev) => ({ ...prev, [contest.key]: result }));
    } catch (err) {
      setStandingsError((prev) => ({ ...prev, [contest.key]: err.message }));
    } finally {
      setLoadingKey(null);
    }
  };

  const handleToggleExpand = (contest) => {
    if (expandedKey === contest.key) {
      setExpandedKey(null);
      return;
    }
    setExpandedKey(contest.key);
    if (contest.platform === 'codeforces' && !standingsMap[contest.key]) {
      loadCodeforcesStandings(contest);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Platform',
      'Contest ID',
      'Contest Name',
      'Date',
      'Shared Participants',
      ...participants.flatMap((p) => [`${p.name} Rank`, `${p.name} Score/Solved`, `${p.name} New Rating`, `${p.name} Delta`]),
      'Contest URL',
    ];
    const rows = filteredContests.map((c) => [
      PLATFORM_META[c.platform]?.name || c.platform,
      c.contestId,
      c.name,
      c.date ? c.date.slice(0, 10) : '',
      c.sharedCount,
      ...participants.flatMap((p) => {
        const entry = c.participants?.[p.id];
        if (!entry) return ['', '', '', ''];
        const scoreStr = entry.problemsSolved !== null && entry.problemsSolved !== undefined
          ? (entry.totalProblems ? `${entry.problemsSolved}/${entry.totalProblems}` : entry.problemsSolved)
          : (entry.score ?? '');
        return [entry.rank ?? '', scoreStr, entry.newRating ?? '', entry.delta ?? ''];
      }),
      c.url || '',
    ]);
    exportToCsv('cp-contest-comparison.csv', headers, rows);
  };

  const visibleParticipantCols = useMemo(() => {
    if (participantFilter === 'all') return participants;
    return participants.filter((p) => p.isMe || p.id === participantFilter);
  }, [participants, participantFilter]);

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink flex items-center gap-2">
            <Trophy className="h-4.5 w-4.5 text-amber-400" /> Contest Comparison
          </h2>
          <p className="text-xs text-muted">
            Side-by-side results organized by platform and contest. Expand Codeforces contests to load exact problem-by-problem standings & public submission links.
          </p>
        </div>
        <button onClick={handleExportCsv} disabled={filteredContests.length === 0} className="btn-secondary text-xs py-1.5 px-3">
          <Download className="h-3.5 w-3.5" /> Export CSV ({filteredContests.length})
        </button>
      </div>

      {/* Filters */}
      <div className="panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="h-3.5 w-3.5 text-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="input-field pl-8 text-xs"
            placeholder="Search contest name or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="select-field text-xs" value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)}>
          <option value="all">All Platforms</option>
          <option value="codeforces">Codeforces</option>
          <option value="leetcode">LeetCode</option>
          <option value="codechef">CodeChef</option>
        </select>
        <select className="select-field text-xs" value={participantFilter} onChange={(e) => setParticipantFilter(e.target.value)}>
          <option value="all">All Participants</option>
          {participants.map((p) => (
            <option key={p.id} value={p.id}>{p.name} {p.isMe ? '(Me)' : ''}</option>
          ))}
        </select>
        <input
          type="date"
          className="input-field text-xs"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          title="From date"
        />
        <input
          type="date"
          className="input-field text-xs"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          title="To date"
        />
        <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-line/60 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={sharedOnly}
                onChange={(e) => setSharedOnly(e.target.checked)}
                className="rounded border-line bg-canvas text-accent focus:ring-accent"
              />
              Shared contests only (≥ 2 participants)
            </label>
            <input
              className="input-field w-44 py-1 text-xs"
              placeholder="Filter problem (in details)..."
              value={problemFilter}
              onChange={(e) => setProblemFilter(e.target.value)}
            />
            <select className="select-field py-1 text-xs" value={solvedStatus} onChange={(e) => setSolvedStatus(e.target.value)}>
              <option value="all">All Problem Statuses</option>
              <option value="solved">Solved by ≥ 1</option>
              <option value="unsolved">Unsolved by All</option>
            </select>
          </div>
          <span className="text-subtle tabular-nums">
            Showing {visibleContests.length} of {filteredContests.length} contests
          </span>
        </div>
      </div>

      {/* Contest List */}
      {visibleContests.length === 0 ? (
        <div className="panel p-10 text-center text-sm text-muted">
          No contests match your current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleContests.map((contest) => {
            const isExpanded = expandedKey === contest.key;
            const standings = standingsMap[contest.key];
            const isLoading = loadingKey === contest.key;
            const errMsg = standingsError[contest.key];

            return (
              <div key={contest.key} className="panel overflow-hidden">
                <button
                  onClick={() => handleToggleExpand(contest)}
                  className="w-full px-4 py-3.5 text-left hover:bg-elevated/35 transition flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlatformBadge platform={contest.platform} showFull />
                      <span className="font-semibold text-sm text-ink truncate">{contest.name}</span>
                      {contest.sharedCount >= 2 && (
                        <span className="rounded-full bg-emerald-500/12 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium text-emerald-400 shrink-0">
                          {contest.sharedCount} compared
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted shrink-0">
                      <span className="tabular-nums">{formatDate(contest.date)}</span>
                      {contest.url && (
                        <a
                          href={contest.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-accent hover:underline inline-flex items-center gap-1"
                        >
                          Contest <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </div>
                  </div>

                  {/* Side-by-side participant summary cells */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {visibleParticipantCols.map((p) => {
                      const entry = contest.participants?.[p.id];
                      return (
                        <div
                          key={p.id}
                          className={`rounded-lg border px-3 py-2 text-xs ${
                            entry
                              ? p.isMe
                                ? 'bg-accent/8 border-accent/25'
                                : 'bg-elevated/50 border-line'
                              : 'bg-canvas/40 border-dashed border-line/70 opacity-65'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-ink truncate">
                              {p.name} {p.isMe ? '(Me)' : ''}
                            </span>
                            {entry ? (
                              <span className="font-mono font-semibold text-ink tabular-nums">
                                {entry.rank ? `#${formatNumber(entry.rank)}` : '—'}
                              </span>
                            ) : (
                              <span className="text-[10px] text-subtle">Did not attend</span>
                            )}
                          </div>
                          {entry && (
                            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-mono text-muted">
                              <span>
                                {entry.newRating !== null ? entry.newRating : '—'}
                                {' '}
                                <span className={entry.delta > 0 ? 'text-emerald-400' : entry.delta < 0 ? 'text-rose-400' : 'text-subtle'}>
                                  ({formatDelta(entry.delta)})
                                </span>
                              </span>
                              <span>
                                {entry.problemsSolved !== null && entry.problemsSolved !== undefined
                                  ? `${entry.problemsSolved}${entry.totalProblems ? `/${entry.totalProblems}` : ''} solved`
                                  : entry.finishTimeSeconds
                                    ? formatDuration(entry.finishTimeSeconds)
                                    : 'Score N/A'}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </button>

                {/* Expanded Contest Problem Breakdown */}
                {isExpanded && (
                  <div className="border-t border-line bg-canvas/50 p-4 space-y-3">
                    {contest.platform !== 'codeforces' ? (
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/8 px-3.5 py-3 text-xs text-amber-200/90 space-y-1.5">
                        <p className="font-medium text-amber-300">
                          Per-problem contest breakdown is not publicly available on {PLATFORM_META[contest.platform].name}.
                        </p>
                        <p className="text-[11px] text-amber-200/75">
                          We only display verified public data (rank, rating change, and solved count/finish time where exposed).
                        </p>
                        {contest.standingsUrl && (
                          <a
                            href={contest.standingsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-accent hover:underline font-medium"
                          >
                            Open official {PLATFORM_META[contest.platform].name} standings <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    ) : isLoading ? (
                      <div className="flex items-center gap-2 text-xs text-muted py-4">
                        <Loader2 className="h-4 w-4 animate-spin text-accent" />
                        Fetching official Codeforces standings for contest #{contest.contestId}...
                      </div>
                    ) : errMsg ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                        <span>{errMsg}</span>
                        <button
                          onClick={() => loadCodeforcesStandings(contest, { refresh: true })}
                          className="btn-secondary text-xs py-1 px-2.5"
                        >
                          Retry
                        </button>
                      </div>
                    ) : standings ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 text-muted">
                            <span>Source: <strong className="text-ink">{standings.source}</strong></span>
                            {standings.fromCache && <span className="text-subtle">· Cached</span>}
                            {standings.stale && <span className="text-amber-400">· Stale</span>}
                            <a
                              href={standings.standingsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-accent hover:underline inline-flex items-center gap-1"
                            >
                              Official Standings <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          <button
                            onClick={() => loadCodeforcesStandings(contest, { refresh: true })}
                            className="btn-secondary text-[11px] py-1 px-2.5"
                          >
                            <RefreshCw className="h-3 w-3" /> Refresh Standings
                          </button>
                        </div>

                        {standings.warning && (
                          <div className="text-[11px] text-amber-300">{standings.warning}</div>
                        )}

                        {standings.rows.length === 0 ? (
                          <p className="text-xs text-subtle py-2">
                            No standing rows returned for the configured Codeforces handles in this contest.
                          </p>
                        ) : (
                          <div className="overflow-x-auto border border-line rounded-lg">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead className="bg-elevated/80 border-b border-line text-[11px] text-muted">
                                <tr>
                                  <th className="px-3 py-2 font-semibold sticky left-0 bg-elevated z-10 min-w-[200px]">Problem</th>
                                  <th className="px-2 py-2 font-semibold">Rating</th>
                                  {standings.rows.map((row) => (
                                    <th key={`${row.handle}-${row.participantType}`} className="px-3 py-2 font-semibold min-w-[140px]">
                                      <div className="text-ink">{row.participantName}</div>
                                      <div className="text-[10px] text-subtle font-mono">
                                        #{row.rank} · {row.points} pts · {row.participantType}
                                      </div>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {standings.problems
                                  .filter((prob) => {
                                    const pf = problemFilter.trim().toLowerCase();
                                    if (pf && !prob.index.toLowerCase().includes(pf) && !prob.name.toLowerCase().includes(pf)) {
                                      return false;
                                    }
                                    const anySolved = standings.rows.some((r) => r.problemResults?.[prob.index]?.solved);
                                    if (solvedStatus === 'solved' && !anySolved) return false;
                                    if (solvedStatus === 'unsolved' && anySolved) return false;
                                    return true;
                                  })
                                  .map((prob) => (
                                    <tr key={prob.index} className="hover:bg-elevated/25">
                                      <td className="px-3 py-2.5 sticky left-0 bg-surface z-10">
                                        <a
                                          href={prob.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="font-medium text-ink hover:text-accent inline-flex items-center gap-1.5"
                                        >
                                          <span className="font-mono text-accent">{prob.index}</span>
                                          <span>{prob.name}</span>
                                          <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                                        </a>
                                      </td>
                                      <td className="px-2 py-2.5 font-mono text-muted tabular-nums">
                                        {prob.rating ?? '—'}
                                      </td>
                                      {standings.rows.map((row) => {
                                        const pr = row.problemResults?.[prob.index];
                                        if (!pr) return <td key={row.handle} className="px-3 py-2.5 text-subtle">—</td>;
                                        return (
                                          <td key={`${row.handle}-${row.participantType}`} className="px-3 py-2.5">
                                            {pr.solved ? (
                                              <div className="space-y-0.5">
                                                <div className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                                  <span className="font-mono">
                                                    {pr.bestSubmissionTimeSeconds !== null
                                                      ? formatDuration(pr.bestSubmissionTimeSeconds)
                                                      : `${pr.points} pts`}
                                                  </span>
                                                  {pr.rejectedAttemptCount > 0 && (
                                                    <span className="text-[10px] text-amber-400">(-{pr.rejectedAttemptCount})</span>
                                                  )}
                                                </div>
                                                {pr.submissionUrl && (
                                                  <div>
                                                    <a
                                                      href={pr.submissionUrl}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="text-[10px] text-accent hover:underline inline-flex items-center gap-0.5"
                                                    >
                                                      Public code <ExternalLink className="h-2.5 w-2.5" />
                                                    </a>
                                                  </div>
                                                )}
                                              </div>
                                            ) : pr.rejectedAttemptCount > 0 ? (
                                              <div className="inline-flex items-center gap-1 text-rose-400 font-mono text-[11px]">
                                                <XCircle className="h-3.5 w-3.5" /> -{pr.rejectedAttemptCount}
                                                {pr.submissionUrl && (
                                                  <a
                                                    href={pr.submissionUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="ml-1 text-[10px] text-accent hover:underline"
                                                  >
                                                    link
                                                  </a>
                                                )}
                                              </div>
                                            ) : (
                                              <span className="inline-flex items-center gap-1 text-subtle text-[11px]">
                                                <MinusCircle className="h-3 w-3" /> —
                                              </span>
                                            )}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}

          {filteredContests.length > limit && (
            <div className="text-center pt-2">
              <button onClick={() => setLimit((n) => n + 40)} className="btn-secondary text-xs">
                Load More Contests ({filteredContests.length - limit} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
