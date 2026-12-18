import React, { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Cake,
  Check,
  CheckCircle2,
  Circle,
  Coffee,
  Gift as GiftIcon,
  Heart,
  MessageSquare,
  Phone,
  Plus,
  Sparkles,
  Utensils,
  Footprints,
  Calendar,
} from 'lucide-react';
import { formatDisplayDate, formatRelativeDays, getUpcomingReminders } from '../crm/dates';
import {
  getContactFullName,
  type CallActivityType,
  type JournalMood,
  type MonicaStoreState,
} from '../crm/types';
import { ContactAvatar } from './Avatar';

interface DashboardViewProps {
  state: MonicaStoreState;
  onSelectContact: (contactId: string) => void;
  onOpenAddContact: () => void;
  onCompleteReminder: (reminderId: string) => void;
  onToggleTask: (taskId: string) => void;
  onAddQuickActivity: (input: {
    contactId: string;
    type: CallActivityType;
    summary: string;
    details: string;
  }) => void;
  onAddQuickJournal: (input: {
    title: string;
    body: string;
    mood: JournalMood;
    contactIds: string[];
  }) => void;
  onOpenReminders: () => void;
  onOpenJournal: () => void;
  onOpenAiCoach: (contactId?: string) => void;
}

const ACTIVITY_ICONS: Record<CallActivityType, React.ReactNode> = {
  call: <Phone className="h-3.5 w-3.5" />,
  coffee: <Coffee className="h-3.5 w-3.5" />,
  dinner: <Utensils className="h-3.5 w-3.5" />,
  walk: <Footprints className="h-3.5 w-3.5" />,
  message: <MessageSquare className="h-3.5 w-3.5" />,
  visit: <Heart className="h-3.5 w-3.5" />,
  event: <Calendar className="h-3.5 w-3.5" />,
};

const MOODS: { value: JournalMood; label: string }[] = [
  { value: 'grateful', label: 'Grateful' },
  { value: 'warm', label: 'Warm' },
  { value: 'joyful', label: 'Joyful' },
  { value: 'reflective', label: 'Reflective' },
  { value: 'milestone', label: 'Milestone' },
  { value: 'tired', label: 'Tired' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  onSelectContact,
  onOpenAddContact,
  onCompleteReminder,
  onToggleTask,
  onAddQuickActivity,
  onAddQuickJournal,
  onOpenReminders,
  onOpenJournal,
  onOpenAiCoach,
}) => {
  const activeContacts = useMemo(
    () => state.contacts.filter((c) => !c.archived),
    [state.contacts],
  );
  const contactById = useMemo(
    () => new Map(state.contacts.map((c) => [c.id, c])),
    [state.contacts],
  );

  const upcoming = useMemo(
    () =>
      getUpcomingReminders(state, {
        daysAhead: 30,
        includeOverdueDays: 7,
        limit: 8,
      }),
    [state],
  );

  const favourites = useMemo(
    () => activeContacts.filter((c) => c.favourite),
    [activeContacts],
  );

  const recentlyViewed = useMemo(
    () =>
      [...activeContacts]
        .filter((c) => c.lastViewedAt)
        .sort((a, b) => (b.lastViewedAt ?? '').localeCompare(a.lastViewedAt ?? ''))
        .slice(0, 5),
    [activeContacts],
  );

  const recentActivities = useMemo(
    () =>
      [...state.activities]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [state.activities],
  );

  const openTasks = useMemo(
    () => state.tasks.filter((t) => !t.completed).slice(0, 5),
    [state.tasks],
  );

  // Quick activity composer
  const [showActivityComposer, setShowActivityComposer] = useState(false);
  const [actContactId, setActContactId] = useState(activeContacts[0]?.id ?? '');
  const [actType, setActType] = useState<CallActivityType>('call');
  const [actSummary, setActSummary] = useState('');
  const [actDetails, setActDetails] = useState('');

  // Quick journal composer
  const [journalTitle, setJournalTitle] = useState('');
  const [journalBody, setJournalBody] = useState('');
  const [journalMood, setJournalMood] = useState<JournalMood>('grateful');
  const [journalContactId, setJournalContactId] = useState('');
  const [journalSavedFlash, setJournalSavedFlash] = useState(false);

  const handleQuickActivitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = actContactId || activeContacts[0]?.id;
    if (!targetId || !actSummary.trim()) return;
    onAddQuickActivity({
      contactId: targetId,
      type: actType,
      summary: actSummary.trim(),
      details: actDetails.trim(),
    });
    setActSummary('');
    setActDetails('');
    setShowActivityComposer(false);
  };

  const handleQuickJournalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalBody.trim() && !journalTitle.trim()) return;
    onAddQuickJournal({
      title: journalTitle.trim() || 'A quiet moment worth remembering',
      body: journalBody.trim() || journalTitle.trim(),
      mood: journalMood,
      contactIds: journalContactId ? [journalContactId] : [],
    });
    setJournalTitle('');
    setJournalBody('');
    setJournalContactId('');
    setJournalSavedFlash(true);
    window.setTimeout(() => setJournalSavedFlash(false), 2400);
  };

  return (
    <div data-testid="monica-dashboard" className="mx-auto max-w-6xl space-y-6 px-6 py-7">
      {/* Top vault summary header (inspired directly by Monica's clean vault dashboard) */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-ink">
            {state.settings.vaultName}
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            {activeContacts.length} people · {upcoming.length} upcoming{' '}
            {upcoming.length === 1 ? 'reminder' : 'reminders'} · {favourites.length} favourites ·{' '}
            {state.journal.length} journal entries
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="dashboard-add-contact-btn"
            onClick={onOpenAddContact}
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-2 text-[13px] font-medium text-action-primary-text hover:bg-action-primary-hover transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add somebody
          </button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Left main column */}
        <div className="space-y-6">
          {/* Upcoming Birthdays & Reminders */}
          <section
            data-testid="dashboard-upcoming-reminders"
            className="rounded-xl border border-hairline bg-card p-5"
          >
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-warning" />
                <h2 className="text-[15.5px] font-semibold text-ink">
                  Upcoming birthdays & reminders
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenReminders}
                className="text-xs font-medium text-muted hover:text-ink transition-colors cursor-pointer"
              >
                View all →
              </button>
            </div>

            {upcoming.length === 0 ? (
              <p className="py-4 text-sm text-muted">
                All clear for the next 30 days. Add a birthday or custom reminder on any contact.
              </p>
            ) : (
              <ul className="divide-y divide-hairline">
                {upcoming.map((item) => {
                  const isSoon = item.daysUntil <= 7;
                  return (
                    <li
                      key={item.id}
                      data-testid={`upcoming-item-${item.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            item.kind === 'birthday'
                              ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                              : 'bg-warning-tint text-warning'
                          }`}
                        >
                          {item.kind === 'birthday' ? (
                            <Cake className="h-4 w-4" />
                          ) : (
                            <Bell className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectContact(item.contactId)}
                              className="truncate text-[13.5px] font-medium text-ink hover:underline cursor-pointer text-left"
                            >
                              {item.title}
                            </button>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                isSoon
                                  ? 'bg-warning-tint text-warning'
                                  : 'bg-sunken text-muted'
                              }`}
                            >
                              {formatRelativeDays(item.daysUntil)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted">
                            <span>{item.contactName}</span>
                            <span>·</span>
                            <span>{formatDisplayDate(item.dueDate, false)}</span>
                            {item.giftHints.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                <GiftIcon className="h-3 w-3" />
                                {item.giftHints[0]}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.kind === 'birthday' && (
                          <button
                            type="button"
                            onClick={() => onOpenAiCoach(item.contactId)}
                            title="Brainstorm gift or draft birthday message"
                            className="inline-flex items-center gap-1 rounded-md border border-hairline px-2 py-1 text-[11.5px] font-medium text-body hover:bg-hover hover:text-ink cursor-pointer"
                          >
                            <Sparkles className="h-3 w-3" />
                            Ideas
                          </button>
                        )}
                        {item.reminderId && (
                          <button
                            type="button"
                            onClick={() => onCompleteReminder(item.reminderId!)}
                            className="inline-flex items-center gap-1 rounded-md border border-hairline px-2 py-1 text-[11.5px] font-medium text-body hover:bg-hover hover:text-ink cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            Done
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Recent Calls & Activities */}
          <section
            data-testid="dashboard-recent-activities"
            className="rounded-xl border border-hairline bg-card p-5"
          >
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted" />
                <h2 className="text-[15.5px] font-semibold text-ink">
                  Recent calls & activities
                </h2>
              </div>
              <button
                type="button"
                data-testid="toggle-quick-activity-btn"
                onClick={() => setShowActivityComposer((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-hairline px-2.5 py-1 text-xs font-medium text-body hover:bg-hover hover:text-ink cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Log interaction
              </button>
            </div>

            {showActivityComposer && activeContacts.length > 0 && (
              <form
                data-testid="quick-activity-form"
                onSubmit={handleQuickActivitySubmit}
                className="mb-4 space-y-2.5 rounded-lg border border-hairline bg-sunken/70 p-3.5"
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    aria-label="Person"
                    value={actContactId || activeContacts[0]?.id || ''}
                    onChange={(e) => setActContactId(e.target.value)}
                    className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-[13px] text-ink"
                  >
                    {activeContacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {getContactFullName(c)}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Interaction type"
                    value={actType}
                    onChange={(e) => setActType(e.target.value as CallActivityType)}
                    className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-[13px] text-ink"
                  >
                    <option value="call">Phone / Video Call</option>
                    <option value="coffee">Coffee / Tea</option>
                    <option value="dinner">Dinner / Meal</option>
                    <option value="walk">Walk / Hike</option>
                    <option value="message">Message</option>
                    <option value="visit">Visit</option>
                    <option value="event">Event</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={actSummary}
                  onChange={(e) => setActSummary(e.target.value)}
                  placeholder="What did you catch up about?"
                  className="w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink placeholder:text-muted"
                />
                <textarea
                  rows={2}
                  value={actDetails}
                  onChange={(e) => setActDetails(e.target.value)}
                  placeholder="Optional details worth remembering..."
                  className="w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink placeholder:text-muted"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowActivityComposer(false)}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted hover:text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
                  >
                    Save log
                  </button>
                </div>
              </form>
            )}

            {recentActivities.length === 0 ? (
              <p className="py-3 text-sm text-muted">
                No interactions logged yet. Record a call, coffee, or walk to build your timeline.
              </p>
            ) : (
              <div className="space-y-3">
                {recentActivities.map((act) => {
                  const person = contactById.get(act.contactId);
                  return (
                    <div
                      key={act.id}
                      className="flex items-start gap-3 rounded-lg border border-hairline/70 bg-sunken/40 p-3"
                    >
                      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-card text-body ring-1 ring-hairline">
                        {ACTIVITY_ICONS[act.type]}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-medium text-ink">
                            <span>{act.summary}</span>
                          </div>
                          <span className="text-[11.5px] text-muted">
                            {formatDisplayDate(act.date, false)}
                          </span>
                        </div>
                        {act.details && (
                          <p className="mt-1 text-[12.5px] leading-relaxed text-body">
                            {act.details}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                          {person && (
                            <button
                              type="button"
                              onClick={() => onSelectContact(person.id)}
                              className="inline-flex items-center gap-1.5 font-medium text-ink/85 hover:underline cursor-pointer"
                            >
                              <ContactAvatar contact={person} size="xs" />
                              {getContactFullName(person)}
                            </button>
                          )}
                          <span>·</span>
                          <span className="capitalize">{act.type}</span>
                          {act.emotion && (
                            <>
                              <span>·</span>
                              <span className="rounded-full bg-card px-2 py-0.5 text-[11px] ring-1 ring-hairline">
                                {act.emotion}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Quick Life Journal */}
          <section
            data-testid="dashboard-quick-journal"
            className="rounded-xl border border-hairline bg-card p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-muted" />
                <h2 className="text-[15.5px] font-semibold text-ink">Quick life journal</h2>
              </div>
              <button
                type="button"
                onClick={onOpenJournal}
                className="text-xs font-medium text-muted hover:text-ink transition-colors cursor-pointer"
              >
                Open journal →
              </button>
            </div>
            <form onSubmit={handleQuickJournalSubmit} className="space-y-2.5">
              <input
                type="text"
                data-testid="quick-journal-title"
                value={journalTitle}
                onChange={(e) => setJournalTitle(e.target.value)}
                placeholder="Headline for today (e.g. Tea with Clara on the porch)"
                className="w-full rounded-lg border border-hairline bg-input px-3 py-2 text-[13.5px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
              />
              <textarea
                rows={3}
                data-testid="quick-journal-body"
                value={journalBody}
                onChange={(e) => setJournalBody(e.target.value)}
                placeholder="Write a few honest lines — for your eyes only..."
                className="w-full rounded-lg border border-hairline bg-input px-3 py-2 text-[13.5px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Journal mood"
                    value={journalMood}
                    onChange={(e) => setJournalMood(e.target.value as JournalMood)}
                    className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                  >
                    {MOODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        Mood: {m.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Tag a person"
                    value={journalContactId}
                    onChange={(e) => setJournalContactId(e.target.value)}
                    className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                  >
                    <option value="">Link a person (optional)</option>
                    {activeContacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        With {getContactFullName(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  {journalSavedFlash && (
                    <span className="text-xs font-medium text-success">Saved to journal</span>
                  )}
                  <button
                    type="submit"
                    data-testid="quick-journal-submit"
                    className="rounded-lg bg-action-primary px-3.5 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
                  >
                    Save entry
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>

        {/* Right rail (mirrors Monica's Favourite people + Recently viewed + Open tasks) */}
        <div className="space-y-5">
          <section
            data-testid="dashboard-favourites"
            className="rounded-xl border border-hairline bg-card p-4"
          >
            <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold text-ink">
              <Heart className="h-4 w-4 text-rose-500" />
              Favourite people
            </h2>
            {favourites.length === 0 ? (
              <p className="text-xs text-muted">
                Star the people closest to you to keep them right here.
              </p>
            ) : (
              <div className="space-y-1.5">
                {favourites.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    data-testid={`favourite-card-${person.id}`}
                    onClick={() => onSelectContact(person.id)}
                    className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-hover transition-colors cursor-pointer"
                  >
                    <ContactAvatar contact={person} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium text-ink">
                        {getContactFullName(person)}
                      </div>
                      <div className="truncate text-[11.5px] text-muted">
                        {person.relationshipToMe}
                        {person.location ? ` · ${person.location}` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section
            data-testid="dashboard-recently-viewed"
            className="rounded-xl border border-hairline bg-card p-4"
          >
            <h2 className="mb-3 text-[14px] font-semibold text-ink">Recently viewed</h2>
            <div className="space-y-1">
              {recentlyViewed.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => onSelectContact(person.id)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-hover transition-colors cursor-pointer"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ContactAvatar contact={person} size="xs" />
                    <span className="truncate text-[13px] font-medium text-ink">
                      {getContactFullName(person)}
                    </span>
                  </span>
                  <span className="ml-2 shrink-0 text-[11px] text-muted">
                    {person.relationshipToMe}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section
            data-testid="dashboard-open-tasks"
            className="rounded-xl border border-hairline bg-card p-4"
          >
            <h2 className="mb-3 text-[14px] font-semibold text-ink">
              Open follow-ups ({openTasks.length})
            </h2>
            {openTasks.length === 0 ? (
              <p className="text-xs text-muted">No open follow-up tasks right now.</p>
            ) : (
              <ul className="space-y-2">
                {openTasks.map((task) => {
                  const person = contactById.get(task.contactId);
                  return (
                    <li key={task.id} className="flex items-start gap-2 text-[13px]">
                      <button
                        type="button"
                        aria-label={`Complete task: ${task.title}`}
                        onClick={() => onToggleTask(task.id)}
                        className="mt-0.5 text-muted hover:text-success cursor-pointer"
                      >
                        {task.completed ? (
                          <CheckCircle2 className="h-4 w-4 text-success" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-ink leading-snug">{task.title}</div>
                        {person && (
                          <button
                            type="button"
                            onClick={() => onSelectContact(person.id)}
                            className="text-[11.5px] text-muted hover:text-ink cursor-pointer"
                          >
                            {getContactFullName(person)}
                            {task.dueDate ? ` · Due ${formatDisplayDate(task.dueDate, false)}` : ''}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
