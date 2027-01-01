import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import {
  Award,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  ExternalLink,
  Code,
  Tag,
  ShieldAlert,
} from 'lucide-react';
import { PlatformBadge, StatusPill } from '../components/Badge.jsx';
import { ActivityHeatmap } from '../components/ActivityHeatmap.jsx';
import {
  PLATFORM_META,
  formatNumber,
  formatDelta,
  formatDate,
  ratingColorClass,
} from '../utils/format.js';

export function AccountAnalysisPage({
  data,
  selectedParticipantId,
  onSelectParticipantId,
}) {
  const participants = data?.participants || [];
  const reports = data?.competitorReports || [];
  const [platform, setPlatform] = useState('codeforces');
  const [topicFilter, setTopicFilter] = useState('');

  const participant = useMemo(
    () => participants.find((p) => p.id === selectedParticipantId) || participants[0] || null,
    [participants, selectedParticipantId]
  );

  const pResult = participant?.platforms?.[platform];
  const pData = pResult?.data || null;
  const pAnalysis = participant?.analysis?.[platform] || null;

  const filteredTopics = useMemo(() => {
    const list = pData?.topics || [];
    if (!topicFilter.trim()) return list.slice(0, 18);
    const q = topicFilter.trim().toLowerCase();
    return list.filter((t) => t.tag.toLowerCase().includes(q)).slice(0, 24);
  }, [pData, topicFilter]);

  const contestTrendData = useMemo(() => {
    return (pData?.contests || []).slice(-30).map((c) => ({
      name: c.name,
      date: c.date ? c.date.slice(0, 10) : '—',
      rating: c.newRating,
      delta: c.delta,
      rank: c.rank,
    }));
  }, [pData]);

  const ratingBucketData = useMemo(() => {
    const buckets = pData?.problems?.ratingBuckets || {};
    return Object.entries(buckets)
      .map(([rating, count]) => ({ rating: Number(rating), count }))
      .sort((a, b) => a.rating - b.rating);
  }, [pData]);

  if (!participant) {
    return (
      <div className="panel p-8 text-center text-sm text-muted">
        Configure at least one profile to inspect detailed account analysis.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {participants.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelectParticipantId(p.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition ${
                participant.id === p.id
                  ? 'bg-accent/15 border-accent/40 text-accent'
                  : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              {p.name} {p.isMe ? '(Me)' : ''}
            </button>
          ))}
        </div>

        <div className="flex rounded-lg border border-line bg-surface p-0.5 text-xs">
          {['codeforces', 'leetcode', 'codechef'].map((pid) => (
            <button
              key={pid}
              onClick={() => setPlatform(pid)}
              className={`rounded-md px-3 py-1.5 font-medium transition ${
                platform === pid ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {PLATFORM_META[pid].name}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Profile + Platform Summary */}
      <section className="panel p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-ink">{participant.name}</h2>
              <PlatformBadge platform={platform} showFull />
              <StatusPill status={pResult?.status || 'unconfigured'} />
            </div>
            {pResult?.handle && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                <a
                  href={pData?.profileUrl || pResult.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-accent hover:underline inline-flex items-center gap-1"
                >
                  @{pResult.handle} <ExternalLink className="h-3 w-3" />
                </a>
                {pData?.country && <span>{pData.country}</span>}
                {pData?.organization && <span>· {pData.organization}</span>}
                {pResult?.fetchedAt && <span>· Fetched {formatDate(pResult.fetchedAt, { withTime: true })}</span>}
              </div>
            )}
          </div>
          {pData && (
            <div className="text-right">
              <div className={`font-mono text-3xl font-bold tabular-nums ${ratingColorClass(platform, pData.rating)}`}>
                {formatNumber(pData.rating)}
              </div>
              <div className="text-xs text-muted">
                {pData.rankTitle} · Peak {formatNumber(pData.maxRating)} ({pData.maxRankTitle || '—'})
              </div>
            </div>
          )}
        </div>

        {!pData ? (
          <div className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">
            {pResult?.status === 'unconfigured'
              ? `No ${PLATFORM_META[platform].name} handle is set for ${participant.name}.`
              : pResult?.error?.message || `Data unavailable for ${PLATFORM_META[platform].name}.`}
          </div>
        ) : (
          <>
            {/* Key Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
              <div className="rounded-lg bg-elevated/60 border border-line p-3">
                <div className="text-subtle">Solved</div>
                <div className="font-mono text-lg font-bold text-ink mt-0.5 tabular-nums">
                  {formatNumber(pData.problems?.solved)}
                </div>
              </div>
              <div className="rounded-lg bg-elevated/60 border border-line p-3">
                <div className="text-subtle">Attempted</div>
                <div className="font-mono text-lg font-bold text-ink mt-0.5 tabular-nums">
                  {pData.problems?.attempted !== null && pData.problems?.attempted !== undefined
                    ? formatNumber(pData.problems.attempted)
                    : 'N/A'}
                </div>
              </div>
              <div className="rounded-lg bg-elevated/60 border border-line p-3">
                <div className="text-subtle">Acceptance Rate</div>
                <div className="font-mono text-lg font-bold text-ink mt-0.5 tabular-nums">
                  {typeof pData.problems?.acceptanceRate === 'number' ? `${pData.problems.acceptanceRate}%` : 'N/A'}
                </div>
              </div>
              <div className="rounded-lg bg-elevated/60 border border-line p-3">
                <div className="text-subtle">Contests</div>
                <div className="font-mono text-lg font-bold text-ink mt-0.5 tabular-nums">
                  {formatNumber(pData.contestsAttended)}
                </div>
              </div>
              <div className="rounded-lg bg-elevated/60 border border-line p-3">
                <div className="text-subtle">Consistency</div>
                <div className="text-sm font-semibold text-ink mt-1">
                  {pAnalysis?.consistency?.consistencyLabel || 'Insufficient data'}
                </div>
              </div>
              <div className="rounded-lg bg-elevated/60 border border-line p-3">
                <div className="text-subtle">Recent 5Δ</div>
                <div className={`font-mono text-lg font-bold mt-0.5 tabular-nums ${
                  (pAnalysis?.consistency?.recentTrend ?? 0) > 0
                    ? 'text-emerald-400'
                    : (pAnalysis?.consistency?.recentTrend ?? 0) < 0
                      ? 'text-rose-400'
                      : 'text-ink'
                }`}>
                  {pAnalysis?.consistency?.recentTrend !== null && pAnalysis?.consistency?.recentTrend !== undefined
                    ? formatDelta(pAnalysis.consistency.recentTrend)
                    : '—'}
                </div>
              </div>
            </div>

            {/* Warnings / Unavailable Disclosures */}
            {(pData.unavailableMetrics?.length > 0 || pData.warnings?.length > 0) && (
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5 text-[11px] text-amber-200/90 flex gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-amber-300">Public data limitations on {PLATFORM_META[platform].name}</div>
                  {pData.unavailableMetrics?.length > 0 && (
                    <p>Unavailable publicly: {pData.unavailableMetrics.join(' · ')}.</p>
                  )}
                  {pData.warnings?.map((w, i) => <p key={i} className="text-amber-200/75">{w}</p>)}
                </div>
              </div>
            )}

            {/* Difficulty & Rating Distribution + Contest Performance */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Rating / Difficulty */}
              <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-ink">Difficulty Breakdown</h3>
                {!pData.problems?.difficulty ? (
                  <p className="text-xs text-subtle py-8 text-center">
                    Difficulty breakdown is not publicly exposed on {PLATFORM_META[platform].name}.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-2.5">
                        <div className="text-[11px] text-emerald-400">{pData.problems.difficulty.labels?.easy || 'Easy'}</div>
                        <div className="font-mono text-lg font-bold text-ink">{formatNumber(pData.problems.difficulty.easy)}</div>
                      </div>
                      <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-2.5">
                        <div className="text-[11px] text-amber-400">{pData.problems.difficulty.labels?.medium || 'Medium'}</div>
                        <div className="font-mono text-lg font-bold text-ink">{formatNumber(pData.problems.difficulty.medium)}</div>
                      </div>
                      <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5">
                        <div className="text-[11px] text-rose-400">{pData.problems.difficulty.labels?.hard || 'Hard'}</div>
                        <div className="font-mono text-lg font-bold text-ink">{formatNumber(pData.problems.difficulty.hard)}</div>
                      </div>
                    </div>

                    {ratingBucketData.length > 0 && (
                      <div className="h-44">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={ratingBucketData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                            <XAxis dataKey="rating" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                            <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                            <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-line)', fontSize: '12px' }} />
                            <Bar dataKey="count" name="Solved" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                    <p className="text-[11px] text-subtle">{pData.problems.sampleNote}</p>
                  </div>
                )}
              </div>

              {/* Contest Rating Delta Trend */}
              <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">Contest Delta & Trend (Last 30)</h3>
                  <span className="text-[11px] text-subtle">
                    Avg Rank: <strong className="font-mono text-ink">{formatNumber(pAnalysis?.consistency?.avgRank)}</strong>
                  </span>
                </div>
                {contestTrendData.length === 0 ? (
                  <p className="text-xs text-subtle py-8 text-center">No rated contests returned for this account.</p>
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={contestTrendData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} minTickGap={24} />
                        <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-line)', fontSize: '12px' }} />
                        <Bar dataKey="delta" name="Rating Δ">
                          {contestTrendData.map((entry, idx) => (
                            <Cell key={idx} fill={(entry.delta ?? 0) >= 0 ? '#10B981' : '#F43F5E'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2 text-[11px] text-center">
                  <div className="rounded bg-elevated/60 p-1.5">
                    <div className="text-subtle">Positive Δ</div>
                    <div className="font-mono text-emerald-400 font-semibold">{formatNumber(pAnalysis?.consistency?.positiveDeltas)}</div>
                  </div>
                  <div className="rounded bg-elevated/60 p-1.5">
                    <div className="text-subtle">Negative Δ</div>
                    <div className="font-mono text-rose-400 font-semibold">{formatNumber(pAnalysis?.consistency?.negativeDeltas)}</div>
                  </div>
                  <div className="rounded bg-elevated/60 p-1.5">
                    <div className="text-subtle">Δ Std Dev</div>
                    <div className="font-mono text-ink font-semibold">{formatNumber(pAnalysis?.consistency?.stdDevDelta)}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Strong & Weak Topics */}
            <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                    <Tag className="h-4 w-4 text-accent" /> Topics, Strong Areas & Weak Areas
                  </h3>
                  <p className="text-[11px] text-subtle">{pAnalysis?.topics?.note}</p>
                </div>
                {pData.topicsAvailable && (
                  <input
                    className="input-field w-48 text-xs py-1.5"
                    placeholder="Filter topic..."
                    value={topicFilter}
                    onChange={(e) => setTopicFilter(e.target.value)}
                  />
                )}
              </div>

              {!pData.topicsAvailable ? (
                <p className="text-xs text-subtle py-4 text-center">
                  Topic/tag data is not publicly exposed on {PLATFORM_META[platform].name}.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 p-3 space-y-2">
                      <div className="text-xs font-semibold text-emerald-400">Strong Topics</div>
                      <div className="flex flex-wrap gap-1.5">
                        {pAnalysis?.topics?.strong?.length ? pAnalysis.topics.strong.map((t) => (
                          <span key={t.tag} className="rounded-md bg-canvas border border-emerald-500/30 px-2 py-1 text-[11px] text-ink">
                            {t.tag} <span className="font-mono text-emerald-400 ml-1">{t.solved}{t.solveRate !== null ? ` (${t.solveRate}%)` : ''}</span>
                          </span>
                        )) : <span className="text-xs text-subtle">Not enough tagged attempts.</span>}
                      </div>
                    </div>
                    <div className="rounded-lg border border-rose-500/25 bg-rose-500/8 p-3 space-y-2">
                      <div className="text-xs font-semibold text-rose-400">Weak / Less-Covered Topics</div>
                      <div className="flex flex-wrap gap-1.5">
                        {pAnalysis?.topics?.weak?.length ? pAnalysis.topics.weak.map((t) => (
                          <span key={t.tag} className="rounded-md bg-canvas border border-rose-500/30 px-2 py-1 text-[11px] text-ink">
                            {t.tag} <span className="font-mono text-rose-400 ml-1">{t.solved}{t.solveRate !== null ? ` (${t.solveRate}%)` : ''}</span>
                          </span>
                        )) : <span className="text-xs text-subtle">No weak tags flagged from current sample.</span>}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {filteredTopics.map((t) => (
                      <div key={t.tag} className="rounded-lg bg-elevated/60 border border-line px-2.5 py-2 text-[11px]">
                        <div className="truncate font-medium text-ink" title={t.tag}>{t.tag}</div>
                        <div className="font-mono text-muted mt-0.5 tabular-nums">
                          {t.solved}{t.attempted !== null ? ` / ${t.attempted}` : ' solved'}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Languages, Verdicts & Milestones */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Code className="h-4 w-4 text-blue-400" /> Languages Used
                </h3>
                {!pData.languages?.length ? (
                  <p className="text-xs text-subtle py-4">Not publicly exposed on this platform.</p>
                ) : (
                  <div className="space-y-2">
                    {pData.languages.slice(0, 7).map((l) => {
                      const max = pData.languages[0].count || 1;
                      return (
                        <div key={l.name} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-ink truncate">{l.name}</span>
                            <span className="font-mono text-muted tabular-nums">{formatNumber(l.count)}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
                            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(l.count / max) * 100}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-ink">Verdict Breakdown</h3>
                {!pData.verdicts?.length ? (
                  <p className="text-xs text-subtle py-4">Verdict stats not publicly exposed on this platform.</p>
                ) : (
                  <div className="space-y-2">
                    {pData.verdicts.slice(0, 7).map((v) => {
                      const max = pData.verdicts[0].count || 1;
                      const barColor = v.verdict === 'AC' ? '#10B981' : v.verdict === 'WA' ? '#F43F5E' : '#F59E0B';
                      return (
                        <div key={v.verdict} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="font-mono text-ink">{v.verdict}</span>
                            <span className="font-mono text-muted tabular-nums">{formatNumber(v.count)}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${(v.count / max) * 100}%`, backgroundColor: barColor }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-400" /> Milestones & Achievements
                </h3>
                {!pData.milestones?.length ? (
                  <p className="text-xs text-subtle py-4">No milestones available from public data.</p>
                ) : (
                  <ul className="space-y-2.5 text-xs">
                    {pData.milestones.slice(0, 6).map((m, idx) => (
                      <li key={idx} className="border-l-2 border-accent/40 pl-2.5">
                        <div className="font-medium text-ink">{m.label}</div>
                        <div className="text-[11px] text-subtle">
                          {m.detail || '—'} {m.date ? `· ${formatDate(m.date)}` : ''}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <ActivityHeatmap
              label={`${participant.name} · ${PLATFORM_META[platform].name} Activity`}
              color={PLATFORM_META[platform].color}
              calendar={pData.activityCalendar || {}}
              weeks={26}
            />
          </>
        )}
      </section>

      {/* Competitor Comparison Reports vs Me */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Competitor Comparison Reports (vs Me)</h2>
          <p className="text-xs text-muted">
            Every comparison bullet is computed strictly from displayed public metrics. Missing platforms are explicitly called out.
          </p>
        </div>

        {reports.length === 0 ? (
          <div className="panel p-6 text-center text-xs text-subtle">
            Add at least one competitor to generate side-by-side comparison reports.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {reports.map((report) => (
              <div key={report.competitorId} className="panel p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-line pb-2.5">
                  <h3 className="text-sm font-semibold text-ink">Me vs {report.competitorName}</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/25 p-3 space-y-1.5">
                    <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5" /> Where I Am Ahead
                    </div>
                    {report.meAhead.length === 0 ? (
                      <p className="text-subtle text-[11px]">No clear leads from available comparable metrics.</p>
                    ) : (
                      <ul className="space-y-1 text-[11px] text-ink/90 list-disc list-inside">
                        {report.meAhead.map((item, i) => <li key={i}>{item}</li>)}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-lg bg-rose-500/8 border border-rose-500/25 p-3 space-y-1.5">
                    <div className="font-semibold text-rose-400 flex items-center gap-1.5">
                      <TrendingDown className="h-3.5 w-3.5" /> Where {report.competitorName} Is Ahead
                    </div>
                    {report.themAhead.length === 0 ? (
                      <p className="text-subtle text-[11px]">No clear leads from available comparable metrics.</p>
                    ) : (
                      <ul className="space-y-1 text-[11px] text-ink/90 list-disc list-inside">
                        {report.themAhead.map((item, i) => <li key={i}>{item}</li>)}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Topic Edges */}
                {report.platformComparisons.some((pc) => pc.topicEdges.me.length || pc.topicEdges.them.length) && (
                  <div className="space-y-2 text-[11px]">
                    <div className="font-semibold text-muted">Topic Coverage Edges</div>
                    {report.platformComparisons.map((pc) => {
                      if (!pc.topicEdges.me.length && !pc.topicEdges.them.length) return null;
                      return (
                        <div key={pc.platform} className="rounded-lg bg-elevated/40 border border-line p-2.5 space-y-1">
                          <div className="font-semibold text-ink">{pc.label}</div>
                          {pc.topicEdges.me.length > 0 && (
                            <p className="text-emerald-300">
                              Me ahead: {pc.topicEdges.me.map((t) => `${t.tag} (${t.mine} vs ${t.theirs})`).join(', ')}
                            </p>
                          )}
                          {pc.topicEdges.them.length > 0 && (
                            <p className="text-rose-300">
                              {report.competitorName} ahead: {pc.topicEdges.them.map((t) => `${t.tag} (${t.theirs} vs ${t.mine})`).join(', ')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {report.incompleteData.length > 0 && (
                  <div className="rounded-lg bg-amber-500/8 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-200/85 space-y-0.5">
                    <div className="font-semibold text-amber-300 flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5" /> Incomplete data
                    </div>
                    {report.incompleteData.map((msg, i) => <p key={i}>{msg}</p>)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
