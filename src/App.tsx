import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AiCoachDrawer, type CoachDrawerTab } from './components/AiCoachDrawer';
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
  addActivity,
  addContact,
  addDebt,
  addGift,
  addJournalEntry,
  addNote,
  addPetToContact,
  addRelationship,
  addReminder,
  addTask,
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
  updateContact,
  updateGiftStatus,
  updateVaultSettings,
  type NewContactInput,
} from './crm/operations';
import { createStarterState } from './crm/starterData';
import { loadMonicaState, saveMonicaState } from './crm/storage';
import type { Contact, MonicaStoreState, ThemePreference } from './crm/types';
import { attachMonicaContactsProvider } from './nimi/contacts-provider';
import { startPassiveNimiLifecycleObserver } from './nimi/runtime';

export const App: React.FC = () => {
  const [state, setState] = useState<MonicaStoreState>(() => loadMonicaState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [contactsMode, setContactsMode] = useState<'directory' | 'graph'>('directory');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals & drawers
  const [contactModalTarget, setContactModalTarget] = useState<Contact | null | undefined>(
    undefined,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [coachTab, setCoachTab] = useState<CoachDrawerTab>('gifts');
  const [coachContactId, setCoachContactId] = useState<string | null>(null);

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

  const resolvedDark =
    state.settings.theme === 'dark' ||
    (state.settings.theme === 'auto' && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedDark);
  }, [resolvedDark]);

  // Persist locally on every state transition
  useEffect(() => {
    saveMonicaState(state);
  }, [state]);

  // Passive Nimi lifecycle observer + cross-app contacts.v1 provider (zero intrusive chrome)
  useEffect(() => {
    const stopLifecycle = startPassiveNimiLifecycleObserver();
    const stopProvider = attachMonicaContactsProvider({
      readState: () => stateRef.current,
    });
    return () => {
      stopLifecycle();
      stopProvider();
    };
  }, []);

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

  const handleCycleTheme = () => {
    const order: ThemePreference[] = ['auto', 'light', 'dark'];
    const idx = order.indexOf(state.settings.theme);
    const next = order[(idx + 1) % order.length];
    setState((prev) => updateVaultSettings(prev, { theme: next }));
  };

  const handleSaveContact = (input: NewContactInput, existingId?: string) => {
    if (existingId) {
      setState((prev) => updateContact(prev, existingId, input));
    } else {
      const created = addContact(state, input);
      setState(created.state);
      setSelectedContactId(created.contact.id);
      setActiveView('contact-detail');
    }
  };

  const openCoach = (contactId?: string | null, tab: CoachDrawerTab = 'gifts') => {
    setCoachContactId(contactId ?? selectedContactId ?? null);
    setCoachTab(tab);
    setCoachOpen(true);
  };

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
          themePreference={state.settings.theme}
          onSearchChange={handleGlobalSearch}
          onNavigate={handleNavigate}
          onOpenAddContact={() => setContactModalTarget(null)}
          onOpenAiCoach={() => openCoach(selectedContactId, 'gifts')}
          onCycleTheme={handleCycleTheme}
          onOpenSettings={() => setSettingsOpen(true)}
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
              themePreference={state.settings.theme}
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

        <main className="flex-1 overflow-y-auto">
          {activeView === 'dashboard' && (
            <DashboardView
              state={state}
              onSelectContact={handleSelectContact}
              onOpenAddContact={() => setContactModalTarget(null)}
              onCompleteReminder={(id) =>
                setState((prev) => completeOrAdvanceReminder(prev, id))
              }
              onToggleTask={(id) => setState((prev) => toggleTaskCompleted(prev, id))}
              onAddQuickActivity={(input) =>
                setState((prev) => addActivity(prev, input).state)
              }
              onAddQuickJournal={(input) =>
                setState((prev) => addJournalEntry(prev, input).state)
              }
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
                setState((prev) => deleteContact(prev, id));
                setSelectedContactId(null);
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
              onAddActivity={(input) =>
                setState((prev) => addActivity(prev, input).state)
              }
              onDeleteActivity={(id) => setState((prev) => deleteActivity(prev, id))}
              onAddReminder={(input) =>
                setState((prev) => addReminder(prev, input).state)
              }
              onCompleteReminder={(id) =>
                setState((prev) => completeOrAdvanceReminder(prev, id))
              }
              onDeleteReminder={(id) => setState((prev) => deleteReminder(prev, id))}
              onAddGift={(input) => setState((prev) => addGift(prev, input).state)}
              onUpdateGiftStatus={(gid, status) =>
                setState((prev) => updateGiftStatus(prev, gid, status))
              }
              onDeleteGift={(id) => setState((prev) => deleteGift(prev, id))}
              onAddNote={(cid, body) =>
                setState((prev) => addNote(prev, cid, body).state)
              }
              onToggleNotePinned={(id) =>
                setState((prev) => toggleNotePinned(prev, id))
              }
              onDeleteNote={(id) => setState((prev) => deleteNote(prev, id))}
              onAddTask={(cid, title, due) =>
                setState((prev) => addTask(prev, cid, title, due).state)
              }
              onToggleTask={(id) => setState((prev) => toggleTaskCompleted(prev, id))}
              onDeleteTask={(id) => setState((prev) => deleteTask(prev, id))}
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
              onAddReminder={(input) =>
                setState((prev) => addReminder(prev, input).state)
              }
              onCompleteReminder={(id) =>
                setState((prev) => completeOrAdvanceReminder(prev, id))
              }
              onDeleteReminder={(id) => setState((prev) => deleteReminder(prev, id))}
            />
          )}

          {activeView === 'journal' && (
            <JournalView
              state={state}
              onSelectContact={handleSelectContact}
              onAddEntry={(input) =>
                setState((prev) => addJournalEntry(prev, input).state)
              }
              onDeleteEntry={(id) => setState((prev) => deleteJournalEntry(prev, id))}
            />
          )}
        </main>
      </div>

      {/* Add / Edit contact modal */}
      {contactModalTarget !== undefined && (
        <ContactFormModal
          existing={contactModalTarget}
          onClose={() => setContactModalTarget(undefined)}
          onSave={handleSaveContact}
        />
      )}

      {/* Vault settings & JSON backup modal */}
      {settingsOpen && (
        <SettingsModal
          state={state}
          onClose={() => setSettingsOpen(false)}
          onUpdateSettings={(patch) =>
            setState((prev) => updateVaultSettings(prev, patch))
          }
          onImportState={(next) => {
            setState(next);
            setSelectedContactId(null);
            setActiveView('dashboard');
          }}
          onResetStarter={() => {
            setState(createStarterState());
            setSelectedContactId(null);
            setActiveView('dashboard');
          }}
        />
      )}

      {/* On-demand AI Relationship & Gift Coach drawer */}
      <AiCoachDrawer
        open={coachOpen}
        initialTab={coachTab}
        initialContactId={coachContactId}
        state={state}
        onClose={() => setCoachOpen(false)}
        onSaveGiftIdea={(input) =>
          setState((prev) => addGift(prev, { ...input, status: 'idea' }).state)
        }
        onLogActivity={(input) =>
          setState((prev) => addActivity(prev, input).state)
        }
        onSaveReminder={(input) =>
          setState((prev) => addReminder(prev, input).state)
        }
      />
    </div>
  );
};

export default App;
