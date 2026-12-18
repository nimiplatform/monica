import React, { useMemo, useState } from 'react';
import { BookOpen, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { formatDisplayDate, formatIsoDate } from '../crm/dates';
import {
  getContactFullName,
  type JournalEntry,
  type JournalMood,
  type MonicaStoreState,
} from '../crm/types';
import { ContactAvatar } from './Avatar';

interface JournalViewProps {
  state: MonicaStoreState;
  onSelectContact: (contactId: string) => void;
  onAddEntry: (input: {
    date: string;
    title: string;
    body: string;
    mood: JournalMood;
    location: string;
    contactIds: string[];
  }) => void;
  onDeleteEntry: (entryId: string) => void;
}

const MOOD_LABELS: Record<JournalMood, string> = {
  grateful: 'Grateful',
  warm: 'Warm',
  joyful: 'Joyful',
  reflective: 'Reflective',
  milestone: 'Milestone',
  tired: 'Tired',
};

export const JournalView: React.FC<JournalViewProps> = ({
  state,
  onSelectContact,
  onAddEntry,
  onDeleteEntry,
}) => {
  const [date, setDate] = useState(() => formatIsoDate(new Date()));
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState<JournalMood>('warm');
  const [location, setLocation] = useState('');
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [filterQuery, setFilterQuery] = useState('');
  const [filterMood, setFilterMood] = useState<JournalMood | 'all'>('all');

  const contactById = useMemo(
    () => new Map(state.contacts.map((c) => [c.id, c])),
    [state.contacts],
  );
  const activeContacts = useMemo(
    () => state.contacts.filter((c) => !c.archived),
    [state.contacts],
  );

  const toggleContact = (id: string) => {
    setSelectedContacts((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() && !title.trim()) return;
    onAddEntry({
      date,
      title: title.trim() || 'Daily reflection',
      body: body.trim() || title.trim(),
      mood,
      location: location.trim(),
      contactIds: selectedContacts,
    });
    setTitle('');
    setBody('');
    setLocation('');
    setSelectedContacts([]);
  };

  const filteredEntries = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return state.journal.filter((entry) => {
      if (filterMood !== 'all' && entry.mood !== filterMood) return false;
      if (!q) return true;
      const peopleNames = entry.contactIds
        .map((id) => contactById.get(id))
        .filter(Boolean)
        .map((c) => getContactFullName(c!))
        .join(' ');
      return `${entry.title} ${entry.body} ${entry.location} ${peopleNames}`
        .toLowerCase()
        .includes(q);
    });
  }, [state.journal, filterQuery, filterMood, contactById]);

  const groupedByMonth = useMemo(() => {
    const groups = new Map<string, JournalEntry[]>();
    for (const entry of filteredEntries) {
      const key = entry.date.slice(0, 7); // YYYY-MM
      const list = groups.get(key) ?? [];
      list.push(entry);
      groups.set(key, list);
    }
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredEntries]);

  return (
    <div data-testid="monica-journal" className="mx-auto max-w-4xl space-y-6 px-6 py-7">
      <header>
        <h1 className="text-[24px] font-semibold tracking-tight text-ink">Life Journal</h1>
        <p className="mt-0.5 text-[13.5px] text-muted">
          A quiet, private chronicle of everyday moments and the people who were part of them.
        </p>
      </header>

      {/* Composer */}
      <form
        data-testid="journal-entry-form"
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-hairline bg-card p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <BookOpen className="h-4 w-4 text-muted" />
            New journal entry
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Entry date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-hairline bg-input px-2.5 py-1 text-xs text-ink"
            />
            <select
              aria-label="Mood"
              value={mood}
              onChange={(e) => setMood(e.target.value as JournalMood)}
              className="rounded-lg border border-hairline bg-input px-2.5 py-1 text-xs text-ink"
            >
              {(Object.keys(MOOD_LABELS) as JournalMood[]).map((m) => (
                <option key={m} value={m}>
                  {MOOD_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-[1fr_200px]">
          <input
            type="text"
            data-testid="journal-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Rainy afternoon bookstore wander)"
            className="rounded-lg border border-hairline bg-input px-3 py-2 text-[13.5px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location (optional)"
            className="rounded-lg border border-hairline bg-input px-3 py-2 text-[13px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
          />
        </div>

        <textarea
          rows={3}
          data-testid="journal-body-input"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="What happened, what did you notice, and how did it feel?"
          className="w-full rounded-lg border border-hairline bg-input px-3 py-2 text-[13.5px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] font-medium text-muted mr-1">People:</span>
            {activeContacts.map((c) => {
              const selected = selectedContacts.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleContact(c.id)}
                  className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'bg-action-primary text-action-primary-text'
                      : 'bg-sunken text-body hover:bg-hover'
                  }`}
                >
                  {c.firstName}
                </button>
              );
            })}
          </div>
          <button
            type="submit"
            data-testid="journal-submit-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add to journal
          </button>
        </div>
      </form>

      {/* Search & mood filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMood('all')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
              filterMood === 'all'
                ? 'bg-action-primary text-action-primary-text'
                : 'border border-hairline bg-card text-body hover:bg-hover'
            }`}
          >
            All moods
          </button>
          {(Object.keys(MOOD_LABELS) as JournalMood[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setFilterMood(m)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                filterMood === m
                  ? 'bg-action-primary text-action-primary-text'
                  : 'border border-hairline bg-card text-body hover:bg-hover'
              }`}
            >
              {MOOD_LABELS[m]}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Search journal..."
            className="w-full rounded-lg border border-hairline bg-input py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted"
          />
        </div>
      </div>

      {/* Timeline */}
      {groupedByMonth.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-card p-10 text-center text-sm text-muted">
          No journal entries match your filter yet.
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByMonth.map(([monthKey, entries]) => (
            <section key={monthKey} className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted uppercase">
                <span>{monthKey}</span>
                <span>·</span>
                <span>
                  {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              <div className="space-y-3 border-l-2 border-hairline pl-4">
                {entries.map((entry) => (
                  <article
                    key={entry.id}
                    data-testid={`journal-card-${entry.id}`}
                    className="rounded-xl border border-hairline bg-card p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-semibold text-ink">{entry.title}</h3>
                          <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-body">
                            {MOOD_LABELS[entry.mood]}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span>{formatDisplayDate(entry.date, true)}</span>
                          {entry.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {entry.location}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete entry ${entry.title}`}
                        onClick={() => onDeleteEntry(entry.id)}
                        className="rounded-md p-1.5 text-muted hover:bg-danger-tint hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-2.5 whitespace-pre-line text-[13.5px] leading-relaxed text-body">
                      {entry.body}
                    </p>
                    {entry.contactIds.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-hairline/70 pt-2.5">
                        <span className="text-[11px] text-muted">With</span>
                        {entry.contactIds.map((cid) => {
                          const person = contactById.get(cid);
                          if (!person) return null;
                          return (
                            <button
                              key={cid}
                              type="button"
                              onClick={() => onSelectContact(cid)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-2 py-0.5 text-[11.5px] font-medium text-ink hover:bg-hover cursor-pointer"
                            >
                              <ContactAvatar contact={person} size="xs" />
                              {getContactFullName(person)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
