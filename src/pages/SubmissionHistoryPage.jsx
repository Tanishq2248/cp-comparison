import React, { useMemo, useState } from 'react';
import {
  History,
  Search,
  Download,
  ExternalLink,
  ArrowUpDown,
  Lock,
} from 'lucide-react';
import { PlatformBadge, VerdictBadge } from '../components/Badge.jsx';
import { PLATFORM_META, formatDate, exportToCsv } from '../utils/format.js';

export function SubmissionHistoryPage({ data }) {
  const participants = data?.participants || [];
  const allSubmissions = data?.submissions || [];

  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [participantFilter, setParticipantFilter] = useState('all');
  const [verdictFilter, setVerdictFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('timestamp');
  const [sortDir, setSortDir] = useState('desc');
  const [pageSize, setPageSize] = useState(50);

  const uniqueVerdicts = useMemo(
    () => [...new Set(allSubmissions.map((s) => s.verdict).filter(Boolean))].sort(),
    [allSubmissions]
  );
  const uniqueLanguages = useMemo(
    () => [...new Set(allSubmissions.map((s) => s.language).filter(Boolean))].sort(),
    [allSubmissions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00Z`) : null;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59Z`) : null;

    const list = allSubmissions.filter((s) => {
      if (platformFilter !== 'all' && s.platform !== platformFilter) return false;
      if (participantFilter !== 'all' && s.participantId !== participantFilter) return false;
      if (verdictFilter !== 'all' && s.verdict !== verdictFilter) return false;
      if (languageFilter !== 'all' && s.language !== languageFilter) return false;
      if (fromMs !== null && s.timestamp && Date.parse(s.timestamp) < fromMs) return false;
      if (toMs !== null && s.timestamp && Date.parse(s.timestamp) > toMs) return false;
      if (q) {
        const hay = `${s.problemName} ${s.problemId} ${s.participantName} ${s.handle} ${s.language} ${s.verdict} ${(s.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let va;
      let vb;
      if (sortBy === 'timestamp') {
        va = a.timestamp ? Date.parse(a.timestamp) : 0;
        vb = b.timestamp ? Date.parse(b.timestamp) : 0;
        return sortDir === 'desc' ? vb - va : va - vb;
      }
      va = String(a[sortBy] || '').toLowerCase();
      vb = String(b[sortBy] || '').toLowerCase();
      return sortDir === 'desc' ? vb.localeCompare(va) : va.localeCompare(vb);
    });

    return list;
  }, [allSubmissions, search, platformFilter, participantFilter, verdictFilter, languageFilter, dateFrom, dateTo, sortBy, sortDir]);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'timestamp' ? 'desc' : 'asc');
    }
  };

  const handleExport = () => {
    const headers = [
      'Participant',
      'Handle',
      'Platform',
      'Problem ID',
      'Problem Name',
      'Verdict',
      'Language',
      'Submission Date',
      'Public Submission URL',
    ];
    const rows = filtered.map((s) => [
      s.participantName,
      s.handle,
      PLATFORM_META[s.platform]?.name || s.platform,
      s.problemId,
      s.problemName,
      s.verdict,
      s.language,
      s.timestamp || '',
      s.submissionUrl || '',
    ]);
    exportToCsv('cp-submission-history.csv', headers, rows);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink flex items-center gap-2">
            <History className="h-4.5 w-4.5 text-blue-400" /> Submission History
          </h2>
          <p className="text-xs text-muted">
            Public submissions across participants. Links go directly to platform submission pages; source code is never copied or stored.
          </p>
        </div>
        <button onClick={handleExport} disabled={filtered.length === 0} className="btn-secondary text-xs py-1.5 px-3">
          <Download className="h-3.5 w-3.5" /> Export CSV ({filtered.length})
        </button>
      </div>

      {/* Platform Coverage Notice */}
      <div className="rounded-lg border border-line bg-elevated/50 px-3.5 py-2.5 text-[11px] text-muted">
        <strong className="text-ink">Coverage note:</strong>{' '}
        <span className="text-blue-400">Codeforces</span> returns up to 250 recent submissions with public code links.{' '}
        <span className="text-amber-400">LeetCode</span> caps public submissions at 20 and keeps source code private.{' '}
        <span className="text-orange-400">CodeChef</span> does not expose a public submission list without authentication.
      </div>

      {/* Filters */}
      <div className="panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="h-3.5 w-3.5 text-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="input-field pl-8 text-xs"
            placeholder="Search problem, handle, tag, language..."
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
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select className="select-field text-xs" value={verdictFilter} onChange={(e) => setVerdictFilter(e.target.value)}>
          <option value="all">All Verdicts</option>
          {uniqueVerdicts.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <select className="select-field text-xs" value={languageFilter} onChange={(e) => setLanguageFilter(e.target.value)}>
          <option value="all">All Languages</option>
          {uniqueLanguages.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-line/60 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-subtle">Date range:</span>
            <input type="date" className="input-field w-auto py-1 text-xs" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            <span className="text-subtle">to</span>
            <input type="date" className="input-field w-auto py-1 text-xs" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <span className="text-subtle tabular-nums">
            Showing {Math.min(pageSize, filtered.length)} of {filtered.length} submissions
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="panel overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            No public submissions match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-elevated/70 border-b border-line text-[11px] text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">
                    <button onClick={() => toggleSort('participantName')} className="inline-flex items-center gap-1 hover:text-ink">
                      Participant <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-semibold">
                    <button onClick={() => toggleSort('platform')} className="inline-flex items-center gap-1 hover:text-ink">
                      Platform <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-semibold min-w-[220px]">
                    <button onClick={() => toggleSort('problemName')} className="inline-flex items-center gap-1 hover:text-ink">
                      Problem <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-semibold">
                    <button onClick={() => toggleSort('verdict')} className="inline-flex items-center gap-1 hover:text-ink">
                      Verdict <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-semibold">
                    <button onClick={() => toggleSort('language')} className="inline-flex items-center gap-1 hover:text-ink">
                      Language <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-semibold">
                    <button onClick={() => toggleSort('timestamp')} className="inline-flex items-center gap-1 hover:text-ink">
                      Submitted <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-semibold text-right">Public Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.slice(0, pageSize).map((s) => (
                  <tr key={`${s.platform}-${s.participantId}-${s.id}`} className="hover:bg-elevated/30 transition">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-medium text-ink">{s.participantName}</div>
                      <div className="text-[10px] font-mono text-subtle">{s.handle}</div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <PlatformBadge platform={s.platform} />
                    </td>
                    <td className="px-3 py-2.5">
                      {s.problemUrl ? (
                        <a href={s.problemUrl} target="_blank" rel="noreferrer" className="text-ink hover:text-accent font-medium inline-flex items-center gap-1">
                          <span>{s.problemName}</span>
                          <ExternalLink className="h-3 w-3 opacity-50 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-ink font-medium">{s.problemName}</span>
                      )}
                      <div className="text-[10px] text-subtle font-mono">
                        {s.problemId}
                        {s.problemRating ? ` · Rating ${s.problemRating}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <VerdictBadge verdict={s.verdict} />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted font-mono text-[11px]">
                      {s.language}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted tabular-nums text-[11px]">
                      {formatDate(s.timestamp, { withTime: true })}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right">
                      {s.submissionUrl ? (
                        <a
                          href={s.submissionUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1 text-xs font-medium hover:underline ${
                            s.codeAvailablePublicly ? 'text-accent' : 'text-muted'
                          }`}
                          title={s.codeAvailablePublicly ? 'Open public submission & code page' : 'Platform hides other users’ code'}
                        >
                          {s.codeAvailablePublicly ? (
                            <>View Code <ExternalLink className="h-3 w-3" /></>
                          ) : (
                            <><Lock className="h-3 w-3" /> Submission</>
                          )}
                        </a>
                      ) : (
                        <span className="text-[11px] text-subtle">Unavailable</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {filtered.length > pageSize && (
        <div className="text-center">
          <button onClick={() => setPageSize((n) => n + 50)} className="btn-secondary text-xs">
            Show More ({filtered.length - pageSize} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
