import React from 'react';
import {
  Bell,
  BookOpen,
  Heart,
  Moon,
  Network,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import type { ThemePreference } from '../crm/types';
import { MonicaLogo } from './Avatar';

export type ActiveView = 'dashboard' | 'contacts' | 'contact-detail' | 'reminders' | 'journal';

interface SidebarProps {
  vaultName: string;
  activeView: ActiveView;
  contactsDisplayMode: 'directory' | 'graph';
  activeContactsCount: number;
  upcomingRemindersCount: number;
  journalCount: number;
  searchQuery: string;
  resolvedDark: boolean;
  themePreference: ThemePreference;
  syncing?: boolean;
  onSearchChange: (value: string) => void;
  onNavigate: (view: ActiveView, opts?: { contactsMode?: 'directory' | 'graph' }) => void;
  onOpenAddContact: () => void;
  onOpenAiCoach: () => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
  onRefreshServer?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  vaultName,
  activeView,
  contactsDisplayMode,
  activeContactsCount,
  upcomingRemindersCount,
  journalCount,
  searchQuery,
  resolvedDark,
  themePreference,
  syncing = false,
  onSearchChange,
  onNavigate,
  onOpenAddContact,
  onOpenAiCoach,
  onCycleTheme,
  onOpenSettings,
  onRefreshServer,
}) => {
  const navBtnClass = (active: boolean) =>
    `flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-card text-ink shadow-xs ring-1 ring-hairline'
        : 'text-body hover:bg-hover hover:text-ink'
    }`;

  return (
    <aside
      data-testid="monica-sidebar"
      className="flex h-full w-64 shrink-0 flex-col border-r border-hairline bg-sunken/70 px-3 py-4"
    >
      {/* Brand header */}
      <div className="mb-3 flex items-center justify-between px-1.5">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <MonicaLogo className="h-6 w-6 text-ink" />
          <div>
            <div className="text-[15px] font-semibold tracking-tight text-ink leading-none">
              Monica
            </div>
            <div className="mt-0.5 text-[11px] text-muted truncate max-w-[140px]">
              {vaultName}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-0.5">
          {onRefreshServer && (
            <button
              type="button"
              data-testid="sidebar-refresh-btn"
              disabled={syncing}
              onClick={onRefreshServer}
              title="Sync from Monica server"
              aria-label="Sync from Monica server"
              className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            data-testid="theme-toggle-btn"
            onClick={onCycleTheme}
            title={`Theme: ${themePreference} (click to switch)`}
            aria-label={`Switch theme (current: ${themePreference})`}
            className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink transition-colors cursor-pointer"
          >
            {resolvedDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Quick search */}
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          data-testid="global-search-input"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search people, tags..."
          aria-label="Search people, tags, or notes"
          className="w-full rounded-lg border border-hairline bg-input py-1.5 pl-8 pr-2.5 text-[13px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
        />
      </div>

      {/* Navigation */}
      <nav aria-label="Vault navigation" className="flex-1 space-y-5 overflow-y-auto">
        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-muted uppercase">
            This Vault
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              data-testid="nav-dashboard"
              onClick={() => onNavigate('dashboard')}
              className={navBtnClass(activeView === 'dashboard')}
            >
              <span className="flex items-center gap-2.5">
                <Heart className="h-4 w-4 opacity-75" />
                Dashboard
              </span>
            </button>
            <button
              type="button"
              data-testid="nav-reminders"
              onClick={() => onNavigate('reminders')}
              className={navBtnClass(activeView === 'reminders')}
            >
              <span className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 opacity-75" />
                Reminders
              </span>
              {upcomingRemindersCount > 0 && (
                <span className="rounded-full bg-warning-tint px-2 py-0.5 text-[11px] font-semibold text-warning">
                  {upcomingRemindersCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-muted uppercase">
            People
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              data-testid="nav-contacts"
              onClick={() => onNavigate('contacts', { contactsMode: 'directory' })}
              className={navBtnClass(
                (activeView === 'contacts' && contactsDisplayMode === 'directory') ||
                  activeView === 'contact-detail',
              )}
            >
              <span className="flex items-center gap-2.5">
                <Users className="h-4 w-4 opacity-75" />
                Contacts
              </span>
              <span className="text-[12px] text-muted">{activeContactsCount}</span>
            </button>
            <button
              type="button"
              data-testid="nav-graph"
              onClick={() => onNavigate('contacts', { contactsMode: 'graph' })}
              className={navBtnClass(
                activeView === 'contacts' && contactsDisplayMode === 'graph',
              )}
            >
              <span className="flex items-center gap-2.5">
                <Network className="h-4 w-4 opacity-75" />
                Relationship Graph
              </span>
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-muted uppercase">
            Life Journal
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              data-testid="nav-journal"
              onClick={() => onNavigate('journal')}
              className={navBtnClass(activeView === 'journal')}
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 opacity-75" />
                Journal
              </span>
              <span className="text-[12px] text-muted">{journalCount}</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Subtle footer actions */}
      <div className="mt-4 space-y-1.5 border-t border-hairline pt-3">
        <button
          type="button"
          data-testid="sidebar-add-contact-btn"
          onClick={onOpenAddContact}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-action-primary px-3 py-2 text-[13px] font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add person
        </button>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            data-testid="sidebar-open-coach-btn"
            onClick={onOpenAiCoach}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-hairline bg-card px-2.5 py-1.5 text-[12.5px] font-medium text-body hover:bg-hover hover:text-ink transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Coach
          </button>
          <button
            type="button"
            data-testid="open-settings-btn"
            onClick={onOpenSettings}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-hairline bg-card px-2.5 py-1.5 text-[12.5px] font-medium text-body hover:bg-hover hover:text-ink transition-colors cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            Server
          </button>
        </div>
      </div>
    </aside>
  );
};
