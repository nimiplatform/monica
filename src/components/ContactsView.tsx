import React, { useMemo, useState } from 'react';
import {
  Archive,
  Cake,
  Coffee,
  LayoutGrid,
  MapPin,
  Network,
  PawPrint,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { computeNextBirthdayOccurrence, formatIsoDate, formatRelativeDays } from '../crm/dates';
import {
  getContactFullName,
  type Contact,
  type ContactCategory,
  type MonicaStoreState,
} from '../crm/types';
import { ContactAvatar } from './Avatar';
import { RelationshipGraph } from './RelationshipGraph';

interface ContactsViewProps {
  state: MonicaStoreState;
  displayMode: 'directory' | 'graph';
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onDisplayModeChange: (mode: 'directory' | 'graph') => void;
  onSelectContact: (contactId: string) => void;
  onToggleFavourite: (contactId: string) => void;
  onOpenAddContact: () => void;
}

type CategoryFilter = 'all' | 'favourites' | ContactCategory | 'archived';

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'favourites', label: 'Favourites' },
  { id: 'family', label: 'Family' },
  { id: 'friend', label: 'Friends' },
  { id: 'work', label: 'Work & Mentors' },
  { id: 'community', label: 'Community' },
  { id: 'archived', label: 'Archived' },
];

export const ContactsView: React.FC<ContactsViewProps> = ({
  state,
  displayMode,
  searchQuery,
  onSearchChange,
  onDisplayModeChange,
  onSelectContact,
  onToggleFavourite,
  onOpenAddContact,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of state.contacts) {
      if (c.archived) continue;
      for (const tag of c.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [state.contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.contacts
      .filter((c) => {
        if (category === 'archived') {
          if (!c.archived) return false;
        } else {
          if (c.archived) return false;
          if (category === 'favourites' && !c.favourite) return false;
          if (
            category !== 'all' &&
            category !== 'favourites' &&
            c.category !== category
          ) {
            return false;
          }
        }
        if (activeTag && !c.tags.includes(activeTag)) return false;
        if (!q) return true;
        const haystack = [
          getContactFullName(c),
          c.nickname,
          c.relationshipToMe,
          c.location,
          c.jobTitle,
          c.company,
          c.bio,
          c.coffeeOrTea,
          ...c.foodPreferences,
          ...c.tags,
          ...c.pets.map((p) => `${p.name} ${p.species}`),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (a.favourite !== b.favourite) return a.favourite ? -1 : 1;
        return getContactFullName(a).localeCompare(getContactFullName(b));
      });
  }, [state.contacts, category, activeTag, searchQuery]);

  const renderContactCard = (contact: Contact) => {
    const nextBday = contact.birthday
      ? computeNextBirthdayOccurrence(contact.birthday, todayIso)
      : null;

    return (
      <div
        key={contact.id}
        data-testid={`contact-card-${contact.id}`}
        className="group relative flex flex-col justify-between rounded-xl border border-hairline bg-card p-4 transition-colors hover:border-hairline-strong"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectContact(contact.id)}
              className="flex min-w-0 items-center gap-3 text-left cursor-pointer"
            >
              <ContactAvatar contact={contact} size="md" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-semibold text-ink group-hover:underline">
                    {getContactFullName(contact)}
                  </span>
                  {contact.archived && (
                    <Archive className="h-3.5 w-3.5 text-muted" aria-label="Archived" />
                  )}
                </div>
                <div className="truncate text-xs text-muted">
                  {contact.relationshipToMe}
                  {contact.nickname ? ` · "${contact.nickname}"` : ''}
                </div>
              </div>
            </button>

            {!contact.archived && (
              <button
                type="button"
                data-testid={`contact-fav-toggle-${contact.id}`}
                onClick={() => onToggleFavourite(contact.id)}
                aria-label={
                  contact.favourite
                    ? `Remove ${getContactFullName(contact)} from favourites`
                    : `Add ${getContactFullName(contact)} to favourites`
                }
                className="rounded-md p-1.5 text-muted hover:bg-hover cursor-pointer"
              >
                <Star
                  className={`h-4 w-4 ${
                    contact.favourite ? 'fill-amber-400 text-amber-500' : 'text-muted'
                  }`}
                />
              </button>
            )}
          </div>

          {contact.bio && (
            <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-body">
              {contact.bio}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5 text-[11.5px] text-muted">
            {contact.location && (
              <span className="inline-flex items-center gap-1 rounded-md bg-sunken px-2 py-0.5">
                <MapPin className="h-3 w-3" />
                {contact.location}
              </span>
            )}
            {nextBday && nextBday.daysUntil <= 45 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-warning-tint px-2 py-0.5 text-warning font-medium">
                <Cake className="h-3 w-3" />
                Birthday {formatRelativeDays(nextBday.daysUntil)}
              </span>
            )}
            {contact.coffeeOrTea && (
              <span className="inline-flex items-center gap-1 rounded-md bg-sunken px-2 py-0.5 truncate max-w-[200px]">
                <Coffee className="h-3 w-3 shrink-0" />
                <span className="truncate">{contact.coffeeOrTea}</span>
              </span>
            )}
            {contact.pets.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-sunken px-2 py-0.5">
                <PawPrint className="h-3 w-3" />
                {contact.pets.map((p) => p.name).join(', ')}
              </span>
            )}
          </div>
        </div>

        {contact.tags.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-hairline/70 pt-3">
            {contact.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  activeTag === tag
                    ? 'bg-action-primary text-action-primary-text'
                    : 'bg-sunken text-body hover:bg-hover'
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-testid="monica-contacts" className="mx-auto max-w-6xl space-y-5 px-6 py-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-ink">
            {displayMode === 'graph' ? 'Relationship Graph' : 'Contacts'}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-muted">
            The people in your vault, their preferences, and how everyone connects.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-hairline bg-sunken p-0.5">
            <button
              type="button"
              data-testid="contacts-view-list"
              onClick={() => onDisplayModeChange('directory')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                displayMode === 'directory'
                  ? 'bg-card text-ink shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Directory
            </button>
            <button
              type="button"
              data-testid="contacts-view-graph"
              onClick={() => onDisplayModeChange('graph')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                displayMode === 'graph'
                  ? 'bg-card text-ink shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              Graph
            </button>
          </div>

          <button
            type="button"
            data-testid="contacts-add-btn"
            onClick={onOpenAddContact}
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-2 text-[13px] font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add person
          </button>
        </div>
      </header>

      {displayMode === 'graph' ? (
        <RelationshipGraph
          ownerName={state.settings.ownerName}
          contacts={state.contacts}
          relationships={state.relationships}
          onSelectContact={onSelectContact}
        />
      ) : (
        <>
          {/* Filter bar */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`contacts-filter-${tab.id}`}
                    onClick={() => setCategory(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      category === tab.id
                        ? 'bg-action-primary text-action-primary-text'
                        : 'border border-hairline bg-card text-body hover:bg-hover'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  data-testid="contacts-search-input"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Filter by name, food, pet..."
                  className="w-full rounded-lg border border-hairline bg-input py-1.5 pl-8 pr-3 text-[13px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
                />
              </div>
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-medium text-muted mr-1">Tags:</span>
                {allTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                      activeTag === tag
                        ? 'bg-action-primary text-action-primary-text'
                        : 'bg-sunken text-body hover:bg-hover'
                    }`}
                  >
                    #{tag} ({count})
                  </button>
                ))}
                {activeTag && (
                  <button
                    type="button"
                    onClick={() => setActiveTag(null)}
                    className="text-xs text-muted underline hover:text-ink ml-1 cursor-pointer"
                  >
                    Clear tag
                  </button>
                )}
              </div>
            )}
          </div>

          {filteredContacts.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-card p-10 text-center">
              <p className="text-sm text-muted">No contacts match the current filters.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredContacts.map(renderContactCard)}
            </div>
          )}
        </>
      )}
    </div>
  );
};
