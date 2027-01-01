import React, { useState } from 'react';
import {
  LayoutDashboard,
  UserCheck,
  Trophy,
  History,
  Users,
  RefreshCw,
  Database,
  Sun,
  Moon,
  Menu,
  X,
  Code2,
  Share2,
  Check,
} from 'lucide-react';
import { formatRelativeTime } from '../utils/format.js';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, desc: 'Summary & Leaderboard' },
  { id: 'analysis', label: 'Account Analysis', icon: UserCheck, desc: 'Topics, Trends & Reports' },
  { id: 'contests', label: 'Contest Comparison', icon: Trophy, desc: 'Side-by-Side Contests' },
  { id: 'submissions', label: 'Submission History', icon: History, desc: 'Searchable Public Logs' },
];

export function Layout({
  activeTab,
  onTabChange,
  children,
  onOpenProfiles,
  onOpenAvailability,
  onRefreshAll,
  onShare,
  shareToast,
  refreshing,
  lastGeneratedAt,
  darkMode,
  onToggleTheme,
  participantCount,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id) => {
    onTabChange(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-line bg-surface/90 sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-line">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 border border-accent/30 text-accent">
            <Code2 className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-ink truncate">CP Comparison</div>
            <div className="text-[11px] text-subtle">LC · CC · CF Analytics</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition ${
                  active
                    ? 'bg-accent/12 text-accent border border-accent/25'
                    : 'text-muted hover:bg-elevated hover:text-ink border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight">{item.label}</div>
                  <div className="text-[11px] text-subtle truncate">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-line space-y-2">
          <button
            onClick={onOpenProfiles}
            className="w-full btn-secondary justify-between text-xs py-2"
          >
            <span className="inline-flex items-center gap-2">
              <Users className="h-3.5 w-3.5" /> Manage Handles
            </span>
            <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-muted border border-line">
              {participantCount}
            </span>
          </button>
          <button
            onClick={onOpenAvailability}
            className="w-full btn-secondary justify-start text-xs py-2"
          >
            <Database className="h-3.5 w-3.5" /> Platform Data Matrix
          </button>
          <div className="flex items-center justify-between pt-1 px-1 text-[11px] text-subtle">
            <span>Synced {lastGeneratedAt ? formatRelativeTime(lastGeneratedAt) : '—'}</span>
            <button
              onClick={onToggleTheme}
              className="rounded-md p-1.5 hover:bg-elevated text-muted hover:text-ink transition"
              title="Toggle light/dark theme"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-surface border-r border-line flex flex-col h-full">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-line">
              <div className="flex items-center gap-2">
                <Code2 className="h-4.5 w-4.5 text-accent" />
                <span className="text-sm font-bold">CP Comparison</span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-1 text-muted hover:text-ink">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                      active ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-elevated hover:text-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-line space-y-2">
              <button onClick={() => { setMobileOpen(false); onOpenProfiles(); }} className="w-full btn-secondary text-xs">
                <Users className="h-3.5 w-3.5" /> Manage Handles ({participantCount})
              </button>
              <button onClick={() => { setMobileOpen(false); onOpenAvailability(); }} className="w-full btn-secondary text-xs">
                <Database className="h-3.5 w-3.5" /> Platform Data Matrix
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 h-14">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-sm sm:text-base font-semibold tracking-tight truncate">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Competitive Programming Comparison'}
              </h1>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onShare && (
                <button
                  onClick={onShare}
                  className="btn-secondary text-xs py-1.5 px-2.5"
                  title="Copy shareable link for this comparison"
                >
                  {shareToast ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{shareToast ? 'Copied!' : 'Share'}</span>
                </button>
              )}
              <button
                onClick={onToggleTheme}
                className="lg:hidden rounded-lg p-2 text-muted hover:bg-elevated hover:text-ink transition"
                title="Toggle theme"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button onClick={onOpenProfiles} className="btn-secondary text-xs py-1.5 px-2.5 hidden sm:inline-flex">
                <Users className="h-3.5 w-3.5" /> Profiles
              </button>
              <button
                onClick={onRefreshAll}
                disabled={refreshing}
                className="btn-primary text-xs py-1.5 px-3"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{refreshing ? 'Refreshing...' : 'Refresh All'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {children}
        </main>

        <footer className="border-t border-line px-4 sm:px-6 py-3 text-[11px] text-subtle flex flex-wrap items-center justify-between gap-2">
          <span>
            Competitive Programming Comparison · Public data only · Ranks are never equated across platforms.
          </span>
          <button onClick={onOpenAvailability} className="hover:text-ink underline underline-offset-2 transition">
            View supported & unavailable metrics
          </button>
        </footer>
      </div>
    </div>
  );
}
