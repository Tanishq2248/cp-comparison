import React from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export function LoadingState({ title = 'Fetching public platform data...', subtitle = 'Each portal is queried separately with rate-limit protection.' }) {
  return (
    <div className="panel flex flex-col items-center justify-center px-6 py-16 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-accent mb-3" />
      <p className="text-sm font-medium text-ink">{title}</p>
      <p className="mt-1 text-xs text-muted max-w-md">{subtitle}</p>
    </div>
  );
}

export function SkeletonGrid({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="panel p-5 animate-pulse space-y-3">
          <div className="h-4 w-24 rounded bg-elevated" />
          <div className="h-8 w-32 rounded bg-elevated" />
          <div className="h-3 w-48 rounded bg-elevated" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="panel flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-elevated border border-line text-muted">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1.5 text-sm text-muted max-w-md">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ title = 'Some data could not be loaded', messages = [], onRetry }) {
  if (!messages.length) return null;
  return (
    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-start justify-between gap-4">
      <div className="flex gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
        <div>
          <p className="font-medium text-rose-300">{title}</p>
          <ul className="mt-1 space-y-0.5 text-xs text-rose-200/85">
            {messages.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary text-xs py-1 px-2.5 shrink-0">
          Retry
        </button>
      )}
    </div>
  );
}
