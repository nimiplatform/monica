import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Bell,
  Briefcase,
  Cake,
  Check,
  CheckCircle2,
  Circle,
  Coffee,
  Edit3,
  Gift as GiftIcon,
  Heart,
  Link2,
  Mail,
  MapPin,
  PawPrint,
  Phone,
  Pin,
  Plus,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  computeCurrentAge,
  computeNextBirthdayOccurrence,
  formatDisplayDate,
  formatIsoDate,
  formatRelativeDays,
} from '../crm/dates';
import { nextGiftStatus } from '../crm/operations';
import {
  getContactFullName,
  type CallActivityType,
  type Contact,
  type DebtDirection,
  type GiftStatus,
  type InteractionInitiator,
  type MonicaStoreState,
  type ReminderFrequency,
} from '../crm/types';
import { ContactAvatar } from './Avatar';

export type ContactDetailTab =
  | 'overview'
  | 'activities'
  | 'reminders'
  | 'gifts'
  | 'notes'
  | 'tasks-debts';

interface ContactDetailViewProps {
  state: MonicaStoreState;
  contact: Contact;
  onBack: () => void;
  onSelectContact: (contactId: string) => void;
  onEditContact: (contact: Contact) => void;
  onToggleFavourite: (contactId: string) => void;
  onToggleArchived: (contactId: string) => void;
  onDeleteContact: (contactId: string) => void;
  onOpenAiCoach: (mode?: 'gifts' | 'message' | 'extract') => void;
  onAddPet: (contactId: string, input: { name: string; species: string; notes: string }) => void;
  onRemovePet: (contactId: string, petId: string) => void;
  onAddRelationship: (fromId: string, toId: string, label: string) => void;
  onRemoveRelationship: (edgeId: string) => void;
  onAddActivity: (input: {
    contactId: string;
    type: CallActivityType;
    date: string;
    summary: string;
    details: string;
    emotion: string;
    initiatedBy: InteractionInitiator;
  }) => void;
  onDeleteActivity: (activityId: string) => void;
  onAddReminder: (input: {
    contactId: string;
    title: string;
    nextDate: string;
    frequency: ReminderFrequency;
    description: string;
  }) => void;
  onCompleteReminder: (reminderId: string) => void;
  onDeleteReminder: (reminderId: string) => void;
  onAddGift: (input: {
    contactId: string;
    title: string;
    status: GiftStatus;
    occasion: string;
    estimatedPrice: string;
    notes: string;
  }) => void;
  onUpdateGiftStatus: (giftId: string, status: GiftStatus) => void;
  onDeleteGift: (giftId: string) => void;
  onAddNote: (contactId: string, body: string) => void;
  onToggleNotePinned: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onAddTask: (contactId: string, title: string, dueDate?: string) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddDebt: (input: {
    contactId: string;
    direction: DebtDirection;
    amount: number;
    reason: string;
    date: string;
  }) => void;
  onToggleDebtSettled: (debtId: string) => void;
  onDeleteDebt: (debtId: string) => void;
}

const GIFT_STATUS_STYLES: Record<GiftStatus, { label: string; cls: string }> = {
  idea: {
    label: 'Idea',
    cls: 'bg-sunken text-body border-hairline',
  },
  planned: {
    label: 'Planned',
    cls: 'bg-warning-tint text-warning border-amber-300/60 dark:border-amber-700/60',
  },
  offered: {
    label: 'Offered',
    cls: 'bg-success-tint text-success border-emerald-300/60 dark:border-emerald-700/60',
  },
  received: {
    label: 'Received',
    cls: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-300/50 dark:border-indigo-700/50',
  },
};

export const ContactDetailView: React.FC<ContactDetailViewProps> = ({
  state,
  contact,
  onBack,
  onSelectContact,
  onEditContact,
  onToggleFavourite,
  onToggleArchived,
  onDeleteContact,
  onOpenAiCoach,
  onAddPet,
  onRemovePet,
  onAddRelationship,
  onRemoveRelationship,
  onAddActivity,
  onDeleteActivity,
  onAddReminder,
  onCompleteReminder,
  onDeleteReminder,
  onAddGift,
  onUpdateGiftStatus,
  onDeleteGift,
  onAddNote,
  onToggleNotePinned,
  onDeleteNote,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddDebt,
  onToggleDebtSettled,
  onDeleteDebt,
}) => {
  const [tab, setTab] = useState<ContactDetailTab>('overview');
  const todayIso = useMemo(() => formatIsoDate(new Date()), []);

  const age = contact.birthday ? computeCurrentAge(contact.birthday, todayIso) : null;
  const nextBday = contact.birthday
    ? computeNextBirthdayOccurrence(contact.birthday, todayIso)
    : null;

  const contactById = useMemo(
    () => new Map(state.contacts.map((c) => [c.id, c])),
    [state.contacts],
  );
  const otherContacts = useMemo(
    () => state.contacts.filter((c) => c.id !== contact.id && !c.archived),
    [state.contacts, contact.id],
  );

  const contactRelationships = useMemo(
    () =>
      state.relationships
        .filter((r) => r.fromContactId === contact.id || r.toContactId === contact.id)
        .map((r) => {
          const otherId = r.fromContactId === contact.id ? r.toContactId : r.fromContactId;
          const other = contactById.get(otherId);
          return other ? { id: r.id, other, label: r.label } : null;
        })
        .filter((x): x is { id: string; other: Contact; label: string } => Boolean(x)),
    [state.relationships, contact.id, contactById],
  );

  const activities = useMemo(
    () =>
      state.activities
        .filter((a) => a.contactId === contact.id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [state.activities, contact.id],
  );

  const reminders = useMemo(
    () =>
      state.reminders
        .filter((r) => r.contactId === contact.id && !r.completedAt)
        .sort((a, b) => a.nextDate.localeCompare(b.nextDate)),
    [state.reminders, contact.id],
  );

  const gifts = useMemo(
    () => state.gifts.filter((g) => g.contactId === contact.id),
    [state.gifts, contact.id],
  );

  const notes = useMemo(
    () =>
      state.notes
        .filter((n) => n.contactId === contact.id)
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [state.notes, contact.id],
  );

  const tasks = useMemo(
    () => state.tasks.filter((t) => t.contactId === contact.id),
    [state.tasks, contact.id],
  );

  const debts = useMemo(
    () => state.debts.filter((d) => d.contactId === contact.id),
    [state.debts, contact.id],
  );

  const netDebt = useMemo(() => {
    return debts
      .filter((d) => !d.settled)
      .reduce((acc, d) => acc + (d.direction === 'they_owe' ? d.amount : -d.amount), 0);
  }, [debts]);

  // Inline form states
  const [petName, setPetName] = useState('');
  const [petSpecies, setPetSpecies] = useState('');
  const [petNotes, setPetNotes] = useState('');

  const [relTargetId, setRelTargetId] = useState('');
  const [relLabel, setRelLabel] = useState('');

  const [actType, setActType] = useState<CallActivityType>('call');
  const [actDate, setActDate] = useState(todayIso);
  const [actSummary, setActSummary] = useState('');
  const [actDetails, setActDetails] = useState('');
  const [actEmotion, setActEmotion] = useState('Warm');
  const [actInitiator, setActInitiator] = useState<InteractionInitiator>('mutual');

  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(todayIso);
  const [remFreq, setRemFreq] = useState<ReminderFrequency>('once');
  const [remDesc, setRemDesc] = useState('');

  const [giftTitle, setGiftTitle] = useState('');
  const [giftStatus, setGiftStatus] = useState<GiftStatus>('idea');
  const [giftOccasion, setGiftOccasion] = useState('Birthday');
  const [giftPrice, setGiftPrice] = useState('');
  const [giftNotes, setGiftNotes] = useState('');

  const [noteBody, setNoteBody] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');

  const [debtDir, setDebtDir] = useState<DebtDirection>('i_owe');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtReason, setDebtReason] = useState('');

  const handleAddPetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!petName.trim()) return;
    onAddPet(contact.id, {
      name: petName.trim(),
      species: petSpecies.trim() || 'Pet',
      notes: petNotes.trim(),
    });
    setPetName('');
    setPetSpecies('');
    setPetNotes('');
  };

  const handleAddRelSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = relTargetId || otherContacts[0]?.id;
    if (!target || !relLabel.trim()) return;
    onAddRelationship(contact.id, target, relLabel.trim());
    setRelLabel('');
  };

  const handleAddActSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actSummary.trim()) return;
    onAddActivity({
      contactId: contact.id,
      type: actType,
      date: actDate,
      summary: actSummary.trim(),
      details: actDetails.trim(),
      emotion: actEmotion.trim() || 'Warm',
      initiatedBy: actInitiator,
    });
    setActSummary('');
    setActDetails('');
  };

  const handleAddRemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remDate) return;
    onAddReminder({
      contactId: contact.id,
      title: remTitle.trim(),
      nextDate: remDate,
      frequency: remFreq,
      description: remDesc.trim(),
    });
    setRemTitle('');
    setRemDesc('');
  };

  const handleAddGiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftTitle.trim()) return;
    onAddGift({
      contactId: contact.id,
      title: giftTitle.trim(),
      status: giftStatus,
      occasion: giftOccasion.trim(),
      estimatedPrice: giftPrice.trim(),
      notes: giftNotes.trim(),
    });
    setGiftTitle('');
    setGiftPrice('');
    setGiftNotes('');
  };

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    onAddNote(contact.id, noteBody.trim());
    setNoteBody('');
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onAddTask(contact.id, taskTitle.trim(), taskDue || undefined);
    setTaskTitle('');
    setTaskDue('');
  };

  const handleAddDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(debtAmount);
    if (!Number.isFinite(num) || num <= 0 || !debtReason.trim()) return;
    onAddDebt({
      contactId: contact.id,
      direction: debtDir,
      amount: num,
      reason: debtReason.trim(),
      date: todayIso,
    });
    setDebtAmount('');
    setDebtReason('');
  };

  const tabs: { id: ContactDetailTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'About & Preferences' },
    { id: 'activities', label: 'Calls & Activities', count: activities.length },
    { id: 'reminders', label: 'Reminders', count: reminders.length + (nextBday ? 1 : 0) },
    { id: 'gifts', label: 'Gifts', count: gifts.length },
    { id: 'notes', label: 'Notes', count: notes.length },
    {
      id: 'tasks-debts',
      label: 'Tasks & Debts',
      count: tasks.filter((t) => !t.completed).length + debts.filter((d) => !d.settled).length,
    },
  ];

  return (
    <div data-testid="monica-contact-detail" className="mx-auto max-w-5xl space-y-5 px-6 py-6">
      {/* Top breadcrumb + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Contacts
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="open-ai-coach-btn"
            onClick={() => onOpenAiCoach('gifts')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3 py-1.5 text-xs font-medium text-ink hover:bg-hover cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Coach
          </button>
          <button
            type="button"
            onClick={() => onToggleFavourite(contact.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-2.5 py-1.5 text-xs font-medium text-body hover:bg-hover cursor-pointer"
          >
            <Star
              className={`h-3.5 w-3.5 ${
                contact.favourite ? 'fill-amber-400 text-amber-500' : ''
              }`}
            />
            {contact.favourite ? 'Favourited' : 'Favourite'}
          </button>
          <button
            type="button"
            onClick={() => onEditContact(contact)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-2.5 py-1.5 text-xs font-medium text-body hover:bg-hover cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onToggleArchived(contact.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-2.5 py-1.5 text-xs font-medium text-body hover:bg-hover cursor-pointer"
          >
            <Archive className="h-3.5 w-3.5" />
            {contact.archived ? 'Restore' : 'Archive'}
          </button>
          <button
            type="button"
            aria-label={`Delete ${getContactFullName(contact)}`}
            onClick={() => {
              onDeleteContact(contact.id);
              onBack();
            }}
            className="rounded-lg border border-hairline bg-card p-1.5 text-muted hover:bg-danger-tint hover:text-danger cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Hero profile card */}
      <section className="rounded-2xl border border-hairline bg-card p-5">
        <div className="flex flex-wrap items-start gap-4">
          <ContactAvatar contact={contact} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-semibold tracking-tight text-ink">
                {getContactFullName(contact)}
              </h1>
              {contact.nickname && (
                <span className="text-sm text-muted">“{contact.nickname}”</span>
              )}
              {contact.pronouns && (
                <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] text-muted">
                  {contact.pronouns}
                </span>
              )}
              <span className="rounded-full bg-sunken px-2.5 py-0.5 text-xs font-medium text-body">
                {contact.relationshipToMe}
              </span>
              {contact.archived && (
                <span className="rounded-full bg-warning-tint px-2 py-0.5 text-[11px] font-medium text-warning">
                  Archived
                </span>
              )}
            </div>

            {contact.bio && (
              <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-body">
                {contact.bio}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
              {contact.birthday && (
                <span className="inline-flex items-center gap-1.5">
                  <Cake className="h-3.5 w-3.5 text-rose-500" />
                  {formatDisplayDate(contact.birthday, true)}
                  {age !== null ? ` (${age} yrs` : ''}
                  {nextBday ? ` · next ${formatRelativeDays(nextBday.daysUntil)})` : age !== null ? ')' : ''}
                </span>
              )}
              {contact.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {contact.location}
                </span>
              )}
              {(contact.jobTitle || contact.company) && (
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5" />
                  {[contact.jobTitle, contact.company].filter(Boolean).join(' · ')}
                </span>
              )}
              {contact.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  {contact.email}
                </span>
              )}
              {contact.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  {contact.phone}
                </span>
              )}
            </div>

            {contact.tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {contact.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-sunken px-2.5 py-0.5 text-[11.5px] font-medium text-body"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Profile tabs */}
      <div className="flex flex-wrap gap-1 border-b border-hairline pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`contact-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-action-primary text-action-primary-text'
                : 'text-body hover:bg-hover hover:text-ink'
            }`}
          >
            {t.label}
            {typeof t.count === 'number' && t.count > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                  tab === t.id ? 'bg-white/20 text-action-primary-text' : 'bg-sunken text-muted'
                }`}
              >
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'overview' && (
        <div className="grid gap-5 md:grid-cols-2">
          {/* Food & preferences */}
          <div className="space-y-4 rounded-xl border border-hairline bg-card p-5">
            <h2 className="flex items-center gap-2 text-[14.5px] font-semibold text-ink">
              <Utensils className="h-4 w-4 text-muted" />
              Food, Drinks & Preferences
            </h2>
            {contact.howWeMet && (
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                  How we met
                </div>
                <p className="mt-1 text-[13px] text-body">{contact.howWeMet}</p>
              </div>
            )}
            {contact.coffeeOrTea && (
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                  Coffee / Tea order
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink">
                  <Coffee className="h-3.5 w-3.5 text-muted" />
                  {contact.coffeeOrTea}
                </p>
              </div>
            )}
            <div>
              <div className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                Favourite foods
              </div>
              {contact.foodPreferences.length === 0 ? (
                <p className="mt-1 text-xs text-muted">None recorded yet — click Edit to add.</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {contact.foodPreferences.map((food) => (
                    <span
                      key={food}
                      className="rounded-full bg-sunken px-2.5 py-0.5 text-xs text-ink"
                    >
                      {food}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                Allergies & Dietary Notes
              </div>
              {contact.allergies.length === 0 ? (
                <p className="mt-1 text-xs text-muted">No allergies listed.</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {contact.allergies.map((allergy) => (
                    <span
                      key={allergy}
                      className="inline-flex items-center gap-1 rounded-full bg-danger-tint px-2.5 py-0.5 text-xs font-medium text-danger"
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {allergy}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Pets & Relationships */}
          <div className="space-y-5">
            {/* Pets */}
            <div className="rounded-xl border border-hairline bg-card p-5">
              <h2 className="mb-3 flex items-center gap-2 text-[14.5px] font-semibold text-ink">
                <PawPrint className="h-4 w-4 text-muted" />
                Pets ({contact.pets.length})
              </h2>
              {contact.pets.length > 0 && (
                <ul className="mb-3 space-y-2">
                  {contact.pets.map((pet) => (
                    <li
                      key={pet.id}
                      className="flex items-start justify-between gap-2 rounded-lg bg-sunken/70 p-2.5"
                    >
                      <div>
                        <div className="text-[13px] font-semibold text-ink">
                          {pet.name}{' '}
                          <span className="font-normal text-muted">· {pet.species}</span>
                        </div>
                        {pet.notes && <p className="mt-0.5 text-xs text-body">{pet.notes}</p>}
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove pet ${pet.name}`}
                        onClick={() => onRemovePet(contact.id, pet.id)}
                        className="rounded p-1 text-muted hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={handleAddPetSubmit} className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={petName}
                    onChange={(e) => setPetName(e.target.value)}
                    placeholder="Pet name"
                    className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                  />
                  <input
                    type="text"
                    value={petSpecies}
                    onChange={(e) => setPetSpecies(e.target.value)}
                    placeholder="Species / breed"
                    className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={petNotes}
                    onChange={(e) => setPetNotes(e.target.value)}
                    placeholder="Optional pet notes..."
                    className="flex-1 rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
                  >
                    Add pet
                  </button>
                </div>
              </form>
            </div>

            {/* Connected relationships */}
            <div className="rounded-xl border border-hairline bg-card p-5">
              <h2 className="mb-3 flex items-center gap-2 text-[14.5px] font-semibold text-ink">
                <Link2 className="h-4 w-4 text-muted" />
                Connected people ({contactRelationships.length})
              </h2>
              {contactRelationships.length > 0 && (
                <ul className="mb-3 space-y-1.5">
                  {contactRelationships.map(({ id, other, label }) => (
                    <li
                      key={id}
                      className="flex items-center justify-between rounded-lg bg-sunken/70 px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectContact(other.id)}
                        className="flex items-center gap-2 text-left hover:underline cursor-pointer"
                      >
                        <ContactAvatar contact={other} size="xs" />
                        <span className="text-[13px] font-medium text-ink">
                          {getContactFullName(other)}
                        </span>
                        <span className="text-xs text-muted">· {label}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove link with ${getContactFullName(other)}`}
                        onClick={() => onRemoveRelationship(id)}
                        className="rounded p-1 text-muted hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {otherContacts.length > 0 && (
                <form onSubmit={handleAddRelSubmit} className="flex flex-wrap gap-2">
                  <select
                    aria-label="Connect with person"
                    value={relTargetId || otherContacts[0]?.id || ''}
                    onChange={(e) => setRelTargetId(e.target.value)}
                    className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                  >
                    {otherContacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {getContactFullName(c)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={relLabel}
                    onChange={(e) => setRelLabel(e.target.value)}
                    placeholder="How they know each other..."
                    className="flex-1 min-w-[130px] rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
                  >
                    Link
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'activities' && (
        <div className="space-y-4">
          <form
            data-testid="contact-activity-form"
            onSubmit={handleAddActSubmit}
            className="space-y-3 rounded-xl border border-hairline bg-card p-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Log a call or activity</h2>
              <button
                type="button"
                onClick={() => onOpenAiCoach('extract')}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Extract from catch-up note →
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-4">
              <select
                aria-label="Activity type"
                value={actType}
                onChange={(e) => setActType(e.target.value as CallActivityType)}
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="call">Call</option>
                <option value="coffee">Coffee / Tea</option>
                <option value="dinner">Dinner / Meal</option>
                <option value="walk">Walk / Hike</option>
                <option value="message">Message</option>
                <option value="visit">Visit</option>
                <option value="event">Event</option>
              </select>
              <input
                type="date"
                aria-label="Activity date"
                value={actDate}
                onChange={(e) => setActDate(e.target.value)}
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              />
              <input
                type="text"
                value={actEmotion}
                onChange={(e) => setActEmotion(e.target.value)}
                placeholder="Vibe (Warm, Grateful...)"
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              />
              <select
                aria-label="Who initiated"
                value={actInitiator}
                onChange={(e) => setActInitiator(e.target.value as InteractionInitiator)}
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="mutual">Mutual</option>
                <option value="me">I reached out</option>
                <option value="them">They reached out</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={actSummary}
              onChange={(e) => setActSummary(e.target.value)}
              placeholder={`Summary (e.g. Caught up with ${contact.firstName} over tea)`}
              className="w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
            />
            <textarea
              rows={2}
              value={actDetails}
              onChange={(e) => setActDetails(e.target.value)}
              placeholder="Highlights or follow-up details..."
              className="w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-action-primary px-3.5 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Log interaction
              </button>
            </div>
          </form>

          {activities.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-card p-8 text-center text-sm text-muted">
              No calls or activities recorded with {contact.firstName} yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {activities.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-hairline bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-sunken px-2 py-0.5 text-[11px] font-medium capitalize text-body">
                          {a.type}
                        </span>
                        <span className="text-[14px] font-semibold text-ink">{a.summary}</span>
                        {a.emotion && (
                          <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] text-muted">
                            {a.emotion}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-muted">
                        {formatDisplayDate(a.date, true)} · Initiated: {a.initiatedBy}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete log ${a.summary}`}
                      onClick={() => onDeleteActivity(a.id)}
                      className="rounded p-1 text-muted hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {a.details && (
                    <p className="mt-2 text-[13px] leading-relaxed text-body">{a.details}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'reminders' && (
        <div className="space-y-4">
          {nextBday && (
            <div className="flex items-center justify-between rounded-xl border border-hairline bg-card p-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400">
                  <Cake className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[14px] font-semibold text-ink">
                    {contact.firstName}&apos;s Birthday
                    {nextBday.turningAge > 0 ? ` (turning ${nextBday.turningAge})` : ''}
                  </div>
                  <div className="text-xs text-muted">
                    {formatDisplayDate(nextBday.nextDate, true)} ·{' '}
                    {formatRelativeDays(nextBday.daysUntil)} · Automatic yearly reminder
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenAiCoach('message')}
                className="inline-flex items-center gap-1 rounded-lg border border-hairline px-2.5 py-1.5 text-xs font-medium text-body hover:bg-hover cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Draft wish
              </button>
            </div>
          )}

          <form
            data-testid="contact-reminder-form"
            onSubmit={handleAddRemSubmit}
            className="space-y-2.5 rounded-xl border border-hairline bg-card p-4"
          >
            <h2 className="text-sm font-semibold text-ink">Add a reminder</h2>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Reminder title..."
                className="sm:col-span-2 rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
              <input
                type="date"
                required
                aria-label="Reminder date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Reminder cadence"
                value={remFreq}
                onChange={(e) => setRemFreq(e.target.value as ReminderFrequency)}
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="once">One-time</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
              <input
                type="text"
                value={remDesc}
                onChange={(e) => setRemDesc(e.target.value)}
                placeholder="Optional note..."
                className="flex-1 rounded-lg border border-hairline bg-input px-3 py-1.5 text-xs text-ink"
              />
              <button
                type="submit"
                className="rounded-lg bg-action-primary px-3.5 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
              >
                Add reminder
              </button>
            </div>
          </form>

          {reminders.length === 0 ? (
            <p className="text-sm text-muted px-1">No custom reminders yet.</p>
          ) : (
            <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-card">
              {reminders.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <Bell className="mt-0.5 h-4 w-4 text-warning" />
                    <div>
                      <div className="text-[13.5px] font-medium text-ink">{r.title}</div>
                      <div className="text-xs text-muted">
                        {formatDisplayDate(r.nextDate, true)} · {r.frequency}
                      </div>
                      {r.description && (
                        <p className="mt-1 text-xs text-body">{r.description}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCompleteReminder(r.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-hairline px-2.5 py-1 text-xs text-body hover:bg-hover cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                      Done
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete reminder ${r.title}`}
                      onClick={() => onDeleteReminder(r.id)}
                      className="rounded p-1 text-muted hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'gifts' && (
        <div data-testid="contact-gifts-panel" className="space-y-4">
          <form
            data-testid="contact-gift-form"
            onSubmit={handleAddGiftSubmit}
            className="space-y-2.5 rounded-xl border border-hairline bg-card p-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <GiftIcon className="h-4 w-4 text-muted" />
                Save a gift idea or history entry
              </h2>
              <button
                type="button"
                onClick={() => onOpenAiCoach('gifts')}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Brainstorm with AI Coach →
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-4">
              <input
                type="text"
                required
                data-testid="gift-title-input"
                value={giftTitle}
                onChange={(e) => setGiftTitle(e.target.value)}
                placeholder="Gift title..."
                className="sm:col-span-2 rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
              <select
                aria-label="Gift status"
                value={giftStatus}
                onChange={(e) => setGiftStatus(e.target.value as GiftStatus)}
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              >
                <option value="idea">Idea</option>
                <option value="planned">Planned</option>
                <option value="offered">Offered</option>
                <option value="received">Received</option>
              </select>
              <input
                type="text"
                value={giftPrice}
                onChange={(e) => setGiftPrice(e.target.value)}
                placeholder="Est. price ($45)"
                className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={giftOccasion}
                onChange={(e) => setGiftOccasion(e.target.value)}
                placeholder="Occasion (Birthday, Holiday...)"
                className="w-44 rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              />
              <input
                type="text"
                value={giftNotes}
                onChange={(e) => setGiftNotes(e.target.value)}
                placeholder="Shop, color, or why they'd love it..."
                className="flex-1 rounded-lg border border-hairline bg-input px-3 py-1.5 text-xs text-ink"
              />
              <button
                type="submit"
                data-testid="gift-submit-btn"
                className="rounded-lg bg-action-primary px-3.5 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
              >
                Save gift
              </button>
            </div>
          </form>

          {gifts.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-card p-8 text-center text-sm text-muted">
              No gift ideas saved yet for {contact.firstName}.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {gifts.map((gift) => {
                const badge = GIFT_STATUS_STYLES[gift.status];
                return (
                  <div
                    key={gift.id}
                    data-testid={`gift-card-${gift.id}`}
                    className="flex flex-col justify-between rounded-xl border border-hairline bg-card p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[14px] font-semibold text-ink">{gift.title}</h3>
                        <button
                          type="button"
                          aria-label={`Delete gift ${gift.title}`}
                          onClick={() => onDeleteGift(gift.id)}
                          className="rounded p-1 text-muted hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <button
                          type="button"
                          data-testid={`gift-status-btn-${gift.id}`}
                          title="Click to cycle status (Idea → Planned → Offered → Received)"
                          onClick={() => onUpdateGiftStatus(gift.id, nextGiftStatus(gift.status))}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer ${badge.cls}`}
                        >
                          {badge.label}
                        </button>
                        {gift.occasion && <span>{gift.occasion}</span>}
                        {gift.estimatedPrice && <span>· {gift.estimatedPrice}</span>}
                      </div>
                      {gift.notes && (
                        <p className="mt-2 text-[12.5px] leading-relaxed text-body">{gift.notes}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'notes' && (
        <div className="space-y-4">
          <form
            data-testid="contact-note-form"
            onSubmit={handleAddNoteSubmit}
            className="space-y-2.5 rounded-xl border border-hairline bg-card p-4"
          >
            <textarea
              rows={3}
              required
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder={`Jot down something thoughtful about ${contact.firstName}...`}
              className="w-full rounded-lg border border-hairline bg-input px-3 py-2 text-[13.5px] text-ink"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-action-primary px-3.5 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
              >
                <StickyNote className="h-3.5 w-3.5" />
                Add note
              </button>
            </div>
          </form>

          {notes.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-card p-8 text-center text-sm text-muted">
              No notes yet for {contact.firstName}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-hairline bg-card p-4"
                >
                  <div>
                    <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-ink">
                      {n.body}
                    </p>
                    <div className="mt-1.5 text-[11.5px] text-muted">
                      {n.pinned ? 'Pinned · ' : ''}
                      {formatDisplayDate(n.createdAt.slice(0, 10), true)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={n.pinned ? 'Unpin note' : 'Pin note'}
                      onClick={() => onToggleNotePinned(n.id)}
                      className={`rounded p-1.5 cursor-pointer ${
                        n.pinned ? 'text-warning' : 'text-muted hover:text-ink'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete note"
                      onClick={() => onDeleteNote(n.id)}
                      className="rounded p-1.5 text-muted hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'tasks-debts' && (
        <div className="grid gap-5 md:grid-cols-2">
          {/* Tasks */}
          <div className="space-y-3 rounded-xl border border-hairline bg-card p-5">
            <h2 className="flex items-center gap-2 text-[14.5px] font-semibold text-ink">
              <Heart className="h-4 w-4 text-muted" />
              Follow-up tasks ({tasks.filter((t) => !t.completed).length} open)
            </h2>
            <form
              data-testid="contact-task-form"
              onSubmit={handleAddTaskSubmit}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add a follow-up task..."
                className="flex-1 min-w-[140px] rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
              />
              <input
                type="date"
                aria-label="Task due date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="rounded-lg border border-hairline bg-input px-2 py-1.5 text-xs text-ink"
              />
              <button
                type="submit"
                className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-action-primary-text cursor-pointer"
              >
                Add
              </button>
            </form>
            {tasks.length === 0 ? (
              <p className="text-xs text-muted">No tasks yet.</p>
            ) : (
              <ul className="space-y-2">
                {tasks.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-sunken/60 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(t.id)}
                      className="flex items-center gap-2 text-left text-[13px] cursor-pointer"
                    >
                      {t.completed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-muted" />
                      )}
                      <span className={t.completed ? 'line-through text-muted' : 'text-ink'}>
                        {t.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete task ${t.title}`}
                      onClick={() => onDeleteTask(t.id)}
                      className="rounded p-1 text-muted hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Debts */}
          <div className="space-y-3 rounded-xl border border-hairline bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[14.5px] font-semibold text-ink">
                <Wallet className="h-4 w-4 text-muted" />
                Informal debts
              </h2>
              <span className="text-xs font-medium text-muted">
                {Math.abs(netDebt) < 0.01
                  ? 'All settled'
                  : netDebt > 0
                    ? `Owes you ${state.settings.defaultCurrency} ${netDebt.toFixed(2)}`
                    : `You owe ${state.settings.defaultCurrency} ${Math.abs(netDebt).toFixed(2)}`}
              </span>
            </div>

            <form
              data-testid="contact-debt-form"
              onSubmit={handleAddDebtSubmit}
              className="space-y-2"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Debt direction"
                  value={debtDir}
                  onChange={(e) => setDebtDir(e.target.value as DebtDirection)}
                  className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                >
                  <option value="i_owe">I owe {contact.firstName}</option>
                  <option value="they_owe">{contact.firstName} owes me</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={debtAmount}
                  onChange={(e) => setDebtAmount(e.target.value)}
                  placeholder="Amount"
                  className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={debtReason}
                  onChange={(e) => setDebtReason(e.target.value)}
                  placeholder="For what? (concert tickets, groceries...)"
                  className="flex-1 rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-medium text-action-primary-text cursor-pointer"
                >
                  Record
                </button>
              </div>
            </form>

            {debts.length === 0 ? (
              <p className="text-xs text-muted">No open or past debts recorded.</p>
            ) : (
              <ul className="space-y-2">
                {debts.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-sunken/60 px-3 py-2 text-xs"
                  >
                    <div className={d.settled ? 'line-through text-muted' : 'text-ink'}>
                      <span className="font-semibold">
                        {d.direction === 'i_owe' ? 'You owe' : 'Owes you'} {d.currency}{' '}
                        {d.amount.toFixed(2)}
                      </span>{' '}
                      — {d.reason}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleDebtSettled(d.id)}
                        className="rounded border border-hairline bg-card px-2 py-0.5 text-[11px] font-medium text-body hover:bg-hover cursor-pointer"
                      >
                        {d.settled ? 'Reopen' : 'Settle'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete debt ${d.reason}`}
                        onClick={() => onDeleteDebt(d.id)}
                        className="rounded p-1 text-muted hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
