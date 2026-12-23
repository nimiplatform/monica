import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AiCoachDrawer, type CoachDrawerTab } from './components/AiCoachDrawer';
import { ConnectMonicaView } from './components/ConnectMonicaView';
import { ContactDetailView } from './components/ContactDetailView';
import { ContactFormModal } from './components/ContactFormModal';
import { ContactsView } from './components/ContactsView';
import { DashboardView } from './components/DashboardView';
import { JournalView } from './components/JournalView';
import { RemindersView } from './components/RemindersView';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar, type ActiveView } from './components/Sidebar';
import { getUpcomingReminders } from './crm/dates';
import {
  createMonicaActivity,
  createMonicaContact,
  createMonicaGift,
  createMonicaJournalEntry,
  createMonicaNote,
  createMonicaReminder,
  createMonicaTask,
  deleteMonicaResource,
  syncMonicaServerState,
  updateMonicaContact,
  updateMonicaTask,
} from './crm/monica-api';
import {
  addDebt,
  addPetToContact,
  addRelationship,
  completeOrAdvanceReminder,
  deleteActivity,
  deleteContact,
  deleteDebt,
  deleteGift,
  deleteJournalEntry,
  deleteNote,
  deleteReminder,
  deleteTask,
  markContactViewed,
  removePetFromContact,
  removeRelationship,
  toggleContactArchived,
  toggleContactFavourite,
  toggleDebtSettled,
  toggleNotePinned,
  toggleTaskCompleted,
  updateGiftStatus,
  updateVaultSettings,
  type NewContactInput,
} from './crm/operations';
import {
  createEmptyMonicaState,
  loadThemePreference,
  purgeLegacyPlaintextPiiCache,
  saveThemePreference,
} from './crm/preferences';
import type { Contact, MonicaStoreState, ThemePreference } from './crm/types';
import {
  abortAllActiveNimiOperations,
  getAccountEpoch,
  startPassiveNimiLifecycleObserver,
} from './nimi/runtime';
import type { MonicaHostConnectionStatus } from './nimi-elements';

export const App: React.FC = () => {
  // Always purge any legacy plaintext PII vault from browser storage immediately on startup.
  const [themePref, setThemePref] = useState<ThemePreference>(() => {
    purgeLegacyPlaintextPiiCache();
    return loadThemePreference();
  });

  // Live CRM data lives strictly in memory while connected — NEVER persisted in plaintext.
  const [state, setState] = useState<MonicaStoreState>(() =>
    createEmptyMonicaState({ theme: themePref }),
  );
  const [connection, setConnection] = useState<MonicaHostConnectionStatus | null>(null);
  const [initialChecking, setInitialChecking] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [contactsMode, setContactsMode] = useState<'directory' | 'graph'>('directory');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [contactModalTarget, setContactModalTarget] = useState<Contact | null | undefined>(
    undefined,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [coachTab, setCoachTab] = useState<CoachDrawerTab>('gifts');
  const [coachContactId, setCoachContactId] = useState<string | null>(null);

  const fetchSeqRef = useRef(0);

  // Theme resolution (auto follows prefers-color-scheme)
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener?.('change', listener);
    return () => mq.removeEventListener?.('change', listener);
  }, []);

  const resolvedDark = themePref === 'dark' || (themePref === 'auto' && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedDark);
  }, [resolvedDark]);

  // Immediately wipe ALL in-memory PII and reset UI back to disconnected state
  const wipeAllInMemoryPii = useCallback(
    (notice?: string) => {
      fetchSeqRef.current += 1;
      abortAllActiveNimiOperations();
      purgeLegacyPlaintextPiiCache();
      setState(createEmptyMonicaState({ theme: themePref }));
      setConnection(null);
      setSelectedContactId(null);
      setSearchQuery('');
      setContactModalTarget(undefined);
      setSettingsOpen(false);
      setCoachOpen(false);
      setCoachContactId(null);
      setActiveView('dashboard');
      setSyncError(null);
      if (notice) {
        setSessionNotice(notice);
      }
    },
    [themePref],
  );

  const syncFromConnectedServer = useCallback(
    async (conn: MonicaHostConnectionStatus) => {
      if (!conn.connected || !conn.proxyBaseUrl) return;
      const reqId = ++fetchSeqRef.current;
      const epochAtStart = getAccountEpoch();
      setSyncing(true);
      setSyncError(null);
      try {
        const synced = await syncMonicaServerState(conn.proxyBaseUrl, {
          vaultName: conn.accountName || conn.serverOrigin || 'Monica Server',
          ownerName: conn.userName || 'Me',
        });
        if (fetchSeqRef.current !== reqId || getAccountEpoch() !== epochAtStart) {
          return;
        }
        setState({
          ...synced,
          settings: {
            ...synced.settings,
            theme: themePref,
          },
        });
      } catch (err) {
        if (fetchSeqRef.current === reqId && getAccountEpoch() === epochAtStart) {
          setSyncError(err instanceof Error ? err.message : 'Failed to sync Monica server data.');
        }
      } finally {
        if (fetchSeqRef.current === reqId) {
          setSyncing(false);
        }
      }
    },
    [themePref],
  );

  // Check existing Electron host connection on mount (honestly disconnected if none)
  useEffect(() => {
    let active = true;
    const host = window.monicaNimiHost;
    if (!host) {
      setInitialChecking(false);
      return;
    }
    void host
      .getConnectionStatus()
      .then((status) => {
        if (!active) return;
        if (status && status.connected && status.proxyBaseUrl) {
          setConnection(status);
          void syncFromConnectedServer(status);
        } else {
          setConnection(null);
        }
      })
      .catch(() => {
        if (active) setConnection(null);
      })
      .finally(() => {
        if (active) setInitialChecking(false);
      });

    return () => {
      active = false;
    };
  }, [syncFromConnectedServer]);

  // Hard-cut App Shell 0.28.0 lifecycle observer:
  // - Revocation / sign-out / account switch IMMEDIATELY wipes all in-memory PII.
  // - Transient disconnect cancels in-flight AI only and preserves active CRM session.
  useEffect(() => {
    const stopLifecycle = startPassiveNimiLifecycleObserver({
      onAccountReset: (reason) => {
        const message =
          reason === 'revoked'
            ? 'Nimi session authorization was revoked. All in-memory Monica CRM data has been wiped.'
            : reason === 'signed-out'
              ? 'Signed out of Nimi. All in-memory Monica CRM data has been wiped.'
              : 'Account switched. Previous in-memory Monica CRM data has been wiped.';
        wipeAllInMemoryPii(message);
      },
      onTransientDisconnect: () => {
        setSyncError('Nimi Runtime temporarily disconnected — active AI generation stopped. Your Monica session remains open.');
      },
    });
    return () => {
      stopLifecycle();
    };
  }, [wipeAllInMemoryPii]);

  const activeContactsCount = useMemo(
    () => state.contacts.filter((c) => !c.archived).length,
    [state.contacts],
  );
  const upcomingRemindersCount = useMemo(
    () => getUpcomingReminders(state, { daysAhead: 30, includeOverdueDays: 7 }).length,
    [state],
  );
  const selectedContact = useMemo(
    () => state.contacts.find((c) => c.id === selectedContactId) ?? null,
    [state.contacts, selectedContactId],
  );

  const proxyBaseUrl = connection?.proxyBaseUrl ?? null;

  const handleUpdateTheme = (next: ThemePreference) => {
    setThemePref(next);
    saveThemePreference(next);
    setState((prev) => updateVaultSettings(prev, { theme: next }));
  };

  const handleCycleTheme = () => {
    const order: ThemePreference[] = ['auto', 'light', 'dark'];
    const idx = order.indexOf(themePref);
    handleUpdateTheme(order[(idx + 1) % order.length]);
  };

  const handleTestConnection = async (input: { serverUrl: string; apiToken: string }) => {
    const host = window.monicaNimiHost;
    if (!host) {
      return {
        ok: false,
        error: 'Monica desktop host bridge is unavailable. Launch Monica in Nimi Electron desktop mode.',
      };
    }
    return host.testConnection(input);
  };

  const handleConnectServer = async (input: { serverUrl: string; apiToken: string }) => {
    const host = window.monicaNimiHost;
    if (!host) {
      return {
        ok: false,
        error: 'Monica desktop host bridge is unavailable. Launch Monica in Nimi Electron desktop mode.',
      };
    }
    const result = await host.connectServer(input);
    if (result.ok && result.status?.connected && result.status.proxyBaseUrl) {
      setSessionNotice(null);
      setConnection(result.status);
      await syncFromConnectedServer(result.status);
      return { ok: true };
    }
    return { ok: false, error: result.error || 'Failed to connect to Monica server.' };
  };

  const handleDisconnectServer = async () => {
    await window.monicaNimiHost?.disconnectServer().catch(() => undefined);
    wipeAllInMemoryPii('Disconnected from Monica server. Saved token cleared and all in-memory PII wiped.');
  };

  const handleNavigate = (
    view: ActiveView,
    opts?: { contactsMode?: 'directory' | 'graph' },
  ) => {
    if (opts?.contactsMode) {
      setContactsMode(opts.contactsMode);
    }
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleSelectContact = (contactId: string) => {
    setSelectedContactId(contactId);
    setState((prev) => markContactViewed(prev, contactId));
    setActiveView('contact-detail');
    setMobileMenuOpen(false);
  };

  const handleGlobalSearch = (q: string) => {
    setSearchQuery(q);
    if (q.trim() && activeView !== 'contacts') {
      setContactsMode('directory');
      setActiveView('contacts');
    }
  };

  const handleSaveContact = async (input: NewContactInput, existingId?: string) => {
    if (!proxyBaseUrl) return;
    setSyncError(null);
    try {
      if (existingId) {
        const updated = await updateMonicaContact(proxyBaseUrl, existingId, {
          firstName: input.firstName,
          lastName: input.lastName,
          nickname: input.nickname,
          birthday: input.birthday,
          description: input.bio,
        });
        setState((prev) => ({
          ...prev,
          contacts: prev.contacts.map((c) => (c.id === existingId ? { ...c, ...updated } : c)),
        }));
      } else {
        const created = await createMonicaContact(proxyBaseUrl, {
          firstName: input.firstName,
          lastName: input.lastName,
          nickname: input.nickname,
          birthday: input.birthday,
          description: input.bio,
          isStarred: input.favourite,
        });
        setState((prev) => ({ ...prev, contacts: [created, ...prev.contacts] }));
        setSelectedContactId(created.id);
        setActiveView('contact-detail');
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to save contact on Monica server.');
    }
  };

  const openCoach = (contactId?: string | null, tab: CoachDrawerTab = 'gifts') => {
    setCoachContactId(contactId ?? selectedContactId ?? null);
    setCoachTab(tab);
    setCoachOpen(true);
  };

  // Honest disconnected startup: show ConnectMonicaView until connected to a real Monica server
  if (initialChecking) {
    return (
      <div
        data-testid="monica-loading-view"
        className="flex min-h-screen w-full items-center justify-center bg-page text-sm text-muted"
      >
        Checking Monica companion connection...
      </div>
    );
  }

  if (!connection?.connected || !proxyBaseUrl) {
    return (
      <ConnectMonicaView
        initialServerUrl={connection?.serverUrl ?? ''}
        noticeMessage={sessionNotice}
        onTestConnection={handleTestConnection}
        onConnect={handleConnectServer}
      />
    );
  }

  return (
    <div
      data-testid="monica-app"
      className="flex h-full min-h-screen w-full bg-page text-ink"
    >
      {/* Desktop sidebar */}
      <div className="hidden md:flex">
        <Sidebar
          vaultName={state.settings.vaultName}
          activeView={activeView}
          contactsDisplayMode={contactsMode}
          activeContactsCount={activeContactsCount}
          upcomingRemindersCount={upcomingRemindersCount}
          journalCount={state.journal.length}
          searchQuery={searchQuery}
          resolvedDark={resolvedDark}
          themePreference={themePref}
          syncing={syncing}
          onSearchChange={handleGlobalSearch}
          onNavigate={handleNavigate}
          onOpenAddContact={() => setContactModalTarget(null)}
          onOpenAiCoach={() => openCoach(selectedContactId, 'gifts')}
          onCycleTheme={handleCycleTheme}
          onOpenSettings={() => setSettingsOpen(true)}
          onRefreshServer={() => void syncFromConnectedServer(connection)}
        />
      </div>

      {/* Mobile drawer sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-30 flex md:hidden bg-black/40">
          <div className="relative flex h-full">
            <Sidebar
              vaultName={state.settings.vaultName}
              activeView={activeView}
              contactsDisplayMode={contactsMode}
              activeContactsCount={activeContactsCount}
              upcomingRemindersCount={upcomingRemindersCount}
              journalCount={state.journal.length}
              searchQuery={searchQuery}
              resolvedDark={resolvedDark}
              themePreference={themePref}
              syncing={syncing}
              onSearchChange={handleGlobalSearch}
              onNavigate={handleNavigate}
              onOpenAddContact={() => {
                setMobileMenuOpen(false);
                setContactModalTarget(null);
              }}
              onOpenAiCoach={() => {
                setMobileMenuOpen(false);
                openCoach(selectedContactId, 'gifts');
              }}
              onCycleTheme={handleCycleTheme}
              onOpenSettings={() => {
                setMobileMenuOpen(false);
                setSettingsOpen(true);
              }}
              onRefreshServer={() => void syncFromConnectedServer(connection)}
            />
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-2 top-3 rounded-md p-1.5 text-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main workspace */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile header bar */}
        <div className="flex items-center justify-between border-b border-hairline bg-card px-4 py-3 md:hidden">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-md p-1.5 text-body hover:bg-hover"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-ink">Monica</span>
          <div className="w-8" />
        </div>

        {syncError && (
          <div
            role="alert"
            data-testid="monica-sync-error"
            className="flex items-center justify-between border-b border-danger/30 bg-danger-tint px-4 py-2 text-xs text-danger"
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="ml-3 rounded px-1.5 py-0.5 hover:bg-card/40 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto">
          {activeView === 'dashboard' && (
            <DashboardView
              state={state}
              onSelectContact={handleSelectContact}
              onOpenAddContact={() => setContactModalTarget(null)}
              onCompleteReminder={(id) =>
                setState((prev) => completeOrAdvanceReminder(prev, id))
              }
              onToggleTask={(id) => {
                const target = state.tasks.find((t) => t.id === id);
                if (!target) return;
                void updateMonicaTask(proxyBaseUrl, target, !target.completed)
                  .then((updated) =>
                    setState((prev) => ({
                      ...prev,
                      tasks: prev.tasks.map((t) => (t.id === id ? updated : t)),
                    })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to update task.'),
                  );
              }}
              onAddQuickActivity={(input) => {
                void createMonicaActivity(proxyBaseUrl, {
                  contactId: input.contactId,
                  summary: input.summary,
                  details: input.details,
                  date: new Date().toISOString().slice(0, 10),
                  type: input.type,
                })
                  .then((created) =>
                    setState((prev) => ({ ...prev, activities: [created, ...prev.activities] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to log activity.'),
                  );
              }}
              onAddQuickJournal={(input) => {
                void createMonicaJournalEntry(proxyBaseUrl, {
                  title: input.title,
                  body: input.body,
                })
                  .then((created) =>
                    setState((prev) => ({ ...prev, journal: [created, ...prev.journal] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save journal entry.'),
                  );
              }}
              onOpenReminders={() => handleNavigate('reminders')}
              onOpenJournal={() => handleNavigate('journal')}
              onOpenAiCoach={(cid) => openCoach(cid, 'gifts')}
            />
          )}

          {activeView === 'contacts' && (
            <ContactsView
              state={state}
              displayMode={contactsMode}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onDisplayModeChange={setContactsMode}
              onSelectContact={handleSelectContact}
              onToggleFavourite={(id) =>
                setState((prev) => toggleContactFavourite(prev, id))
              }
              onOpenAddContact={() => setContactModalTarget(null)}
            />
          )}

          {activeView === 'contact-detail' && selectedContact && (
            <ContactDetailView
              state={state}
              contact={selectedContact}
              onBack={() => handleNavigate('contacts', { contactsMode: 'directory' })}
              onSelectContact={handleSelectContact}
              onEditContact={(c) => setContactModalTarget(c)}
              onToggleFavourite={(id) =>
                setState((prev) => toggleContactFavourite(prev, id))
              }
              onToggleArchived={(id) =>
                setState((prev) => toggleContactArchived(prev, id))
              }
              onDeleteContact={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'contacts', id)
                  .then(() => {
                    setState((prev) => deleteContact(prev, id));
                    setSelectedContactId(null);
                    setActiveView('contacts');
                  })
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete contact.'),
                  );
              }}
              onOpenAiCoach={(mode) => openCoach(selectedContact.id, mode ?? 'gifts')}
              onAddPet={(cid, input) =>
                setState((prev) => addPetToContact(prev, cid, input))
              }
              onRemovePet={(cid, pid) =>
                setState((prev) => removePetFromContact(prev, cid, pid))
              }
              onAddRelationship={(from, to, label) =>
                setState((prev) => addRelationship(prev, from, to, label))
              }
              onRemoveRelationship={(edgeId) =>
                setState((prev) => removeRelationship(prev, edgeId))
              }
              onAddActivity={(input) => {
                void createMonicaActivity(proxyBaseUrl, {
                  contactId: input.contactId,
                  summary: input.summary,
                  details: input.details,
                  date: input.date || new Date().toISOString().slice(0, 10),
                  type: input.type,
                })
                  .then((created) =>
                    setState((prev) => ({ ...prev, activities: [created, ...prev.activities] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save activity.'),
                  );
              }}
              onDeleteActivity={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'activities', id)
                  .then(() => setState((prev) => deleteActivity(prev, id)))
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete activity.'),
                  );
              }}
              onAddReminder={(input) => {
                void createMonicaReminder(proxyBaseUrl, {
                  contactId: input.contactId,
                  title: input.title,
                  nextDate: input.nextDate,
                  frequency: input.frequency ?? 'once',
                  description: input.description,
                })
                  .then((created) =>
                    setState((prev) => ({ ...prev, reminders: [created, ...prev.reminders] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save reminder.'),
                  );
              }}
              onCompleteReminder={(id) =>
                setState((prev) => completeOrAdvanceReminder(prev, id))
              }
              onDeleteReminder={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'reminders', id)
                  .then(() => setState((prev) => deleteReminder(prev, id)))
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete reminder.'),
                  );
              }}
              onAddGift={(input) => {
                void createMonicaGift(proxyBaseUrl, {
                  contactId: input.contactId,
                  title: input.title,
                  status: input.status,
                  notes: input.notes,
                  estimatedPrice: input.estimatedPrice,
                })
                  .then((created) =>
                    setState((prev) => ({ ...prev, gifts: [created, ...prev.gifts] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save gift.'),
                  );
              }}
              onUpdateGiftStatus={(gid, status) =>
                setState((prev) => updateGiftStatus(prev, gid, status))
              }
              onDeleteGift={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'gifts', id)
                  .then(() => setState((prev) => deleteGift(prev, id)))
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete gift.'),
                  );
              }}
              onAddNote={(cid, body) => {
                void createMonicaNote(proxyBaseUrl, { contactId: cid, body })
                  .then((created) =>
                    setState((prev) => ({ ...prev, notes: [created, ...prev.notes] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save note.'),
                  );
              }}
              onToggleNotePinned={(id) =>
                setState((prev) => toggleNotePinned(prev, id))
              }
              onDeleteNote={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'notes', id)
                  .then(() => setState((prev) => deleteNote(prev, id)))
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete note.'),
                  );
              }}
              onAddTask={(cid, title) => {
                void createMonicaTask(proxyBaseUrl, { contactId: cid, title })
                  .then((created) =>
                    setState((prev) => ({ ...prev, tasks: [created, ...prev.tasks] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save task.'),
                  );
              }}
              onToggleTask={(id) => {
                const target = state.tasks.find((t) => t.id === id);
                if (!target) return;
                void updateMonicaTask(proxyBaseUrl, target, !target.completed)
                  .then((updated) =>
                    setState((prev) => ({
                      ...prev,
                      tasks: prev.tasks.map((t) => (t.id === id ? updated : t)),
                    })),
                  )
                  .catch(() => setState((prev) => toggleTaskCompleted(prev, id)));
              }}
              onDeleteTask={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'tasks', id)
                  .then(() => setState((prev) => deleteTask(prev, id)))
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete task.'),
                  );
              }}
              onAddDebt={(input) => setState((prev) => addDebt(prev, input).state)}
              onToggleDebtSettled={(id) =>
                setState((prev) => toggleDebtSettled(prev, id))
              }
              onDeleteDebt={(id) => setState((prev) => deleteDebt(prev, id))}
            />
          )}

          {activeView === 'reminders' && (
            <RemindersView
              state={state}
              onSelectContact={handleSelectContact}
              onAddReminder={(input) => {
                void createMonicaReminder(proxyBaseUrl, {
                  contactId: input.contactId,
                  title: input.title,
                  nextDate: input.nextDate,
                  frequency: input.frequency ?? 'once',
                  description: input.description,
                })
                  .then((created) =>
                    setState((prev) => ({ ...prev, reminders: [created, ...prev.reminders] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save reminder.'),
                  );
              }}
              onCompleteReminder={(id) =>
                setState((prev) => completeOrAdvanceReminder(prev, id))
              }
              onDeleteReminder={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'reminders', id)
                  .then(() => setState((prev) => deleteReminder(prev, id)))
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete reminder.'),
                  );
              }}
            />
          )}

          {activeView === 'journal' && (
            <JournalView
              state={state}
              onSelectContact={handleSelectContact}
              onAddEntry={(input) => {
                void createMonicaJournalEntry(proxyBaseUrl, {
                  title: input.title,
                  body: input.body,
                })
                  .then((created) =>
                    setState((prev) => ({ ...prev, journal: [created, ...prev.journal] })),
                  )
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to save journal entry.'),
                  );
              }}
              onDeleteEntry={(id) => {
                void deleteMonicaResource(proxyBaseUrl, 'journal', id)
                  .then(() => setState((prev) => deleteJournalEntry(prev, id)))
                  .catch((err) =>
                    setSyncError(err instanceof Error ? err.message : 'Failed to delete journal entry.'),
                  );
              }}
            />
          )}
        </main>
      </div>

      {/* Add / Edit contact modal */}
      {contactModalTarget !== undefined && (
        <ContactFormModal
          existing={contactModalTarget}
          onClose={() => setContactModalTarget(undefined)}
          onSave={(input, existingId) => void handleSaveContact(input, existingId)}
        />
      )}

      {/* Server connection & privacy modal */}
      {settingsOpen && (
        <SettingsModal
          settings={state.settings}
          connection={connection}
          syncing={syncing}
          onClose={() => setSettingsOpen(false)}
          onUpdateTheme={handleUpdateTheme}
          onRefreshServer={() => syncFromConnectedServer(connection)}
          onDisconnectServer={handleDisconnectServer}
        />
      )}

      {/* On-demand AI Relationship & Gift Coach drawer */}
      <AiCoachDrawer
        open={coachOpen}
        initialTab={coachTab}
        initialContactId={coachContactId}
        state={state}
        onClose={() => setCoachOpen(false)}
        onSaveGiftIdea={(input) => {
          void createMonicaGift(proxyBaseUrl, {
            contactId: input.contactId,
            title: input.title,
            status: 'idea',
            notes: input.notes,
            estimatedPrice: input.estimatedPrice,
          })
            .then((created) =>
              setState((prev) => ({ ...prev, gifts: [created, ...prev.gifts] })),
            )
            .catch((err) =>
              setSyncError(err instanceof Error ? err.message : 'Failed to save gift idea.'),
            );
        }}
        onLogActivity={(input) => {
          void createMonicaActivity(proxyBaseUrl, {
            contactId: input.contactId,
            summary: input.summary,
            details: input.details,
            date: input.date,
            type: input.type,
          })
            .then((created) =>
              setState((prev) => ({ ...prev, activities: [created, ...prev.activities] })),
            )
            .catch((err) =>
              setSyncError(err instanceof Error ? err.message : 'Failed to log activity.'),
            );
        }}
        onSaveReminder={(input) => {
          void createMonicaReminder(proxyBaseUrl, {
            contactId: input.contactId,
            title: input.title,
            nextDate: input.nextDate,
            frequency: input.frequency,
            description: input.description,
          })
            .then((created) =>
              setState((prev) => ({ ...prev, reminders: [created, ...prev.reminders] })),
            )
            .catch((err) =>
              setSyncError(err instanceof Error ? err.message : 'Failed to save reminder.'),
            );
        }}
      />
    </div>
  );
};

export default App;
