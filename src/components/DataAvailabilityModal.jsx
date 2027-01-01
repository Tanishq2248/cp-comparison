import React from 'react';
import { X, CheckCircle2, AlertCircle, MinusCircle } from 'lucide-react';

function CellBadge({ item }) {
  if (!item) return null;
  if (item.status === 'supported') {
    return (
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
          <CheckCircle2 className="h-3 w-3" /> Supported
        </span>
        <p className="text-[11px] text-muted leading-snug">{item.note}</p>
      </div>
    );
  }
  if (item.status === 'partial') {
    return (
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 border border-amber-500/30 px-2 py-0.5 text-[11px] font-medium text-amber-400">
          <AlertCircle className="h-3 w-3" /> Partial
        </span>
        <p className="text-[11px] text-muted leading-snug">{item.note}</p>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 border border-rose-500/30 px-2 py-0.5 text-[11px] font-medium text-rose-400">
        <MinusCircle className="h-3 w-3" /> Unavailable
      </span>
      <p className="text-[11px] text-muted leading-snug">{item.note}</p>
    </div>
  );
}

export function DataAvailabilityModal({ open, onClose, matrix = [] }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Platform Data Availability Matrix</h2>
            <p className="text-xs text-muted mt-0.5">
              Only official or publicly accessible endpoints are used. Unavailable fields are clearly marked rather than estimated.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink transition">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-elevated border-b border-line z-10">
              <tr>
                <th className="px-4 py-3 font-semibold text-ink min-w-[200px]">Metric</th>
                <th className="px-4 py-3 font-semibold text-blue-400 min-w-[200px]">Codeforces</th>
                <th className="px-4 py-3 font-semibold text-amber-400 min-w-[200px]">LeetCode</th>
                <th className="px-4 py-3 font-semibold text-orange-400 min-w-[200px]">CodeChef</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {matrix.map((row) => (
                <tr key={row.metric} className="hover:bg-elevated/30">
                  <td className="px-4 py-3 font-medium text-ink align-top">{row.metric}</td>
                  <td className="px-4 py-3 align-top"><CellBadge item={row.codeforces} /></td>
                  <td className="px-4 py-3 align-top"><CellBadge item={row.leetcode} /></td>
                  <td className="px-4 py-3 align-top"><CellBadge item={row.codechef} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
