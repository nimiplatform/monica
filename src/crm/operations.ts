import { advanceDateByFrequency, formatIsoDate } from './dates';
import type {
  CallActivity,
  CallActivityType,
  Contact,
  ContactCategory,
  ContactTask,
  Debt,
  DebtDirection,
  Gift,
  GiftStatus,
  IdentityTone,
  InteractionInitiator,
  JournalEntry,
  JournalMood,
  MonicaStoreState,
  Note,
  Pet,
  RelationshipEdge,
  Reminder,
  ReminderFrequency,
  VaultSettings,
} from './types';

const TONES: readonly IdentityTone[] = ['indigo', 'sage', 'amber', 'violet', 'teal', 'rose'];

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export interface NewContactInput {
  readonly firstName: string;
  readonly lastName?: string;
  readonly nickname?: string;
  readonly pronouns?: string;
  readonly relationshipToMe?: string;
  readonly category?: ContactCategory;
  readonly tone?: IdentityTone;
  readonly favourite?: boolean;
  readonly birthday?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly location?: string;
  readonly jobTitle?: string;
  readonly company?: string;
  readonly howWeMet?: string;
  readonly bio?: string;
  readonly foodPreferences?: readonly string[];
  readonly allergies?: readonly string[];
  readonly coffeeOrTea?: string;
  readonly tags?: readonly string[];
}

export function addContact(
  state: MonicaStoreState,
  input: NewContactInput,
  now: Date = new Date(),
): { state: MonicaStoreState; contact: Contact } {
  const nowIso = now.toISOString();
  const firstName = input.firstName.trim();
  const tone = input.tone ?? TONES[state.contacts.length % TONES.length];
  const contact: Contact = {
    id: createId('contact'),
    firstName,
    lastName: (input.lastName ?? '').trim(),
    nickname: (input.nickname ?? '').trim(),
    pronouns: (input.pronouns ?? '').trim(),
    relationshipToMe: (input.relationshipToMe ?? '').trim() || 'Friend',
    category: input.category ?? 'friend',
    tone,
    favourite: Boolean(input.favourite),
    archived: false,
    birthday: input.birthday?.trim() || undefined,
    email: (input.email ?? '').trim(),
    phone: (input.phone ?? '').trim(),
    location: (input.location ?? '').trim(),
    jobTitle: (input.jobTitle ?? '').trim(),
    company: (input.company ?? '').trim(),
    howWeMet: (input.howWeMet ?? '').trim(),
    bio: (input.bio ?? '').trim(),
    foodPreferences: (input.foodPreferences ?? []).map((s) => s.trim()).filter(Boolean),
    allergies: (input.allergies ?? []).map((s) => s.trim()).filter(Boolean),
    coffeeOrTea: (input.coffeeOrTea ?? '').trim(),
    pets: [],
    tags: (input.tags ?? []).map((s) => s.trim()).filter(Boolean),
    lastViewedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return {
    contact,
    state: {
      ...state,
      contacts: [contact, ...state.contacts],
    },
  };
}

export function updateContact(
  state: MonicaStoreState,
  contactId: string,
  patch: Partial<Omit<Contact, 'id' | 'createdAt'>>,
  now: Date = new Date(),
): MonicaStoreState {
  const nowIso = now.toISOString();
  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId ? { ...c, ...patch, updatedAt: nowIso } : c,
    ),
  };
}

export function toggleContactFavourite(
  state: MonicaStoreState,
  contactId: string,
): MonicaStoreState {
  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId ? { ...c, favourite: !c.favourite } : c,
    ),
  };
}

export function toggleContactArchived(
  state: MonicaStoreState,
  contactId: string,
): MonicaStoreState {
  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId
        ? { ...c, archived: !c.archived, favourite: c.archived ? c.favourite : false }
        : c,
    ),
  };
}

export function markContactViewed(
  state: MonicaStoreState,
  contactId: string,
  now: Date = new Date(),
): MonicaStoreState {
  const nowIso = now.toISOString();
  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId ? { ...c, lastViewedAt: nowIso } : c,
    ),
  };
}

export function deleteContact(state: MonicaStoreState, contactId: string): MonicaStoreState {
  return {
    ...state,
    contacts: state.contacts.filter((c) => c.id !== contactId),
    relationships: state.relationships.filter(
      (r) => r.fromContactId !== contactId && r.toContactId !== contactId,
    ),
    activities: state.activities.filter((a) => a.contactId !== contactId),
    reminders: state.reminders.filter((r) => r.contactId !== contactId),
    gifts: state.gifts.filter((g) => g.contactId !== contactId),
    notes: state.notes.filter((n) => n.contactId !== contactId),
    tasks: state.tasks.filter((t) => t.contactId !== contactId),
    debts: state.debts.filter((d) => d.contactId !== contactId),
    journal: state.journal.map((j) => ({
      ...j,
      contactIds: j.contactIds.filter((id) => id !== contactId),
    })),
  };
}

export function addPetToContact(
  state: MonicaStoreState,
  contactId: string,
  input: { name: string; species: string; notes?: string },
): MonicaStoreState {
  const pet: Pet = {
    id: createId('pet'),
    name: input.name.trim(),
    species: input.species.trim() || 'Pet',
    notes: (input.notes ?? '').trim(),
  };
  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId ? { ...c, pets: [...c.pets, pet] } : c,
    ),
  };
}

export function removePetFromContact(
  state: MonicaStoreState,
  contactId: string,
  petId: string,
): MonicaStoreState {
  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId ? { ...c, pets: c.pets.filter((p) => p.id !== petId) } : c,
    ),
  };
}

export function addRelationship(
  state: MonicaStoreState,
  fromContactId: string,
  toContactId: string,
  label: string,
): MonicaStoreState {
  if (!fromContactId || !toContactId || fromContactId === toContactId) return state;
  const cleanLabel = label.trim() || 'Connected';
  const duplicate = state.relationships.some(
    (r) =>
      (r.fromContactId === fromContactId && r.toContactId === toContactId) ||
      (r.fromContactId === toContactId && r.toContactId === fromContactId),
  );
  if (duplicate) {
    return {
      ...state,
      relationships: state.relationships.map((r) =>
        (r.fromContactId === fromContactId && r.toContactId === toContactId) ||
        (r.fromContactId === toContactId && r.toContactId === fromContactId)
          ? { ...r, label: cleanLabel }
          : r,
      ),
    };
  }
  const edge: RelationshipEdge = {
    id: createId('rel'),
    fromContactId,
    toContactId,
    label: cleanLabel,
  };
  return { ...state, relationships: [...state.relationships, edge] };
}

export function removeRelationship(state: MonicaStoreState, edgeId: string): MonicaStoreState {
  return {
    ...state,
    relationships: state.relationships.filter((r) => r.id !== edgeId),
  };
}

export interface NewGiftInput {
  readonly contactId: string;
  readonly title: string;
  readonly status?: GiftStatus;
  readonly occasion?: string;
  readonly estimatedPrice?: string;
  readonly url?: string;
  readonly notes?: string;
  readonly date?: string;
}

export function addGift(
  state: MonicaStoreState,
  input: NewGiftInput,
  now: Date = new Date(),
): { state: MonicaStoreState; gift: Gift } {
  const gift: Gift = {
    id: createId('gift'),
    contactId: input.contactId,
    title: input.title.trim(),
    status: input.status ?? 'idea',
    occasion: (input.occasion ?? '').trim(),
    estimatedPrice: (input.estimatedPrice ?? '').trim(),
    url: (input.url ?? '').trim(),
    notes: (input.notes ?? '').trim(),
    date: input.date?.trim() || undefined,
    createdAt: now.toISOString(),
  };
  return {
    gift,
    state: {
      ...state,
      gifts: [gift, ...state.gifts],
    },
  };
}

const GIFT_STATUS_ORDER: readonly GiftStatus[] = ['idea', 'planned', 'offered', 'received'];

export function nextGiftStatus(current: GiftStatus): GiftStatus {
  const idx = GIFT_STATUS_ORDER.indexOf(current);
  return GIFT_STATUS_ORDER[(idx + 1) % GIFT_STATUS_ORDER.length];
}

export function updateGiftStatus(
  state: MonicaStoreState,
  giftId: string,
  status: GiftStatus,
  now: Date = new Date(),
): MonicaStoreState {
  return {
    ...state,
    gifts: state.gifts.map((g) =>
      g.id === giftId
        ? {
            ...g,
            status,
            date: status === 'offered' || status === 'received' ? g.date ?? formatIsoDate(now) : g.date,
          }
        : g,
    ),
  };
}

export function deleteGift(state: MonicaStoreState, giftId: string): MonicaStoreState {
  return {
    ...state,
    gifts: state.gifts.filter((g) => g.id !== giftId),
  };
}

export interface NewActivityInput {
  readonly contactId: string;
  readonly type: CallActivityType;
  readonly date?: string;
  readonly summary: string;
  readonly details?: string;
  readonly emotion?: string;
  readonly initiatedBy?: InteractionInitiator;
}

export function addActivity(
  state: MonicaStoreState,
  input: NewActivityInput,
  now: Date = new Date(),
): { state: MonicaStoreState; activity: CallActivity } {
  const activity: CallActivity = {
    id: createId('act'),
    contactId: input.contactId,
    type: input.type,
    date: input.date?.trim() || formatIsoDate(now),
    summary: input.summary.trim(),
    details: (input.details ?? '').trim(),
    emotion: (input.emotion ?? '').trim() || 'Warm',
    initiatedBy: input.initiatedBy ?? 'mutual',
    createdAt: now.toISOString(),
  };
  return {
    activity,
    state: {
      ...state,
      activities: [activity, ...state.activities],
    },
  };
}

export function deleteActivity(state: MonicaStoreState, activityId: string): MonicaStoreState {
  return {
    ...state,
    activities: state.activities.filter((a) => a.id !== activityId),
  };
}

export interface NewReminderInput {
  readonly contactId: string;
  readonly title: string;
  readonly nextDate: string;
  readonly frequency?: ReminderFrequency;
  readonly description?: string;
}

export function addReminder(
  state: MonicaStoreState,
  input: NewReminderInput,
  now: Date = new Date(),
): { state: MonicaStoreState; reminder: Reminder } {
  const reminder: Reminder = {
    id: createId('rem'),
    contactId: input.contactId,
    title: input.title.trim(),
    nextDate: input.nextDate.trim() || formatIsoDate(now),
    frequency: input.frequency ?? 'once',
    description: (input.description ?? '').trim(),
    createdAt: now.toISOString(),
  };
  return {
    reminder,
    state: {
      ...state,
      reminders: [reminder, ...state.reminders],
    },
  };
}

export function completeOrAdvanceReminder(
  state: MonicaStoreState,
  reminderId: string,
  now: Date = new Date(),
): MonicaStoreState {
  return {
    ...state,
    reminders: state.reminders.map((r) => {
      if (r.id !== reminderId) return r;
      if (r.frequency === 'once') {
        return { ...r, completedAt: now.toISOString() };
      }
      return {
        ...r,
        nextDate: advanceDateByFrequency(r.nextDate, r.frequency),
      };
    }),
  };
}

export function deleteReminder(state: MonicaStoreState, reminderId: string): MonicaStoreState {
  return {
    ...state,
    reminders: state.reminders.filter((r) => r.id !== reminderId),
  };
}

export function addNote(
  state: MonicaStoreState,
  contactId: string,
  body: string,
  pinned = false,
  now: Date = new Date(),
): { state: MonicaStoreState; note: Note } {
  const nowIso = now.toISOString();
  const note: Note = {
    id: createId('note'),
    contactId,
    body: body.trim(),
    pinned,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return {
    note,
    state: {
      ...state,
      notes: [note, ...state.notes],
    },
  };
}

export function toggleNotePinned(state: MonicaStoreState, noteId: string): MonicaStoreState {
  return {
    ...state,
    notes: state.notes.map((n) => (n.id === noteId ? { ...n, pinned: !n.pinned } : n)),
  };
}

export function deleteNote(state: MonicaStoreState, noteId: string): MonicaStoreState {
  return {
    ...state,
    notes: state.notes.filter((n) => n.id !== noteId),
  };
}

export function addTask(
  state: MonicaStoreState,
  contactId: string,
  title: string,
  dueDate?: string,
  now: Date = new Date(),
): { state: MonicaStoreState; task: ContactTask } {
  const task: ContactTask = {
    id: createId('task'),
    contactId,
    title: title.trim(),
    completed: false,
    dueDate: dueDate?.trim() || undefined,
    createdAt: now.toISOString(),
  };
  return {
    task,
    state: {
      ...state,
      tasks: [task, ...state.tasks],
    },
  };
}

export function toggleTaskCompleted(state: MonicaStoreState, taskId: string): MonicaStoreState {
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)),
  };
}

export function deleteTask(state: MonicaStoreState, taskId: string): MonicaStoreState {
  return {
    ...state,
    tasks: state.tasks.filter((t) => t.id !== taskId),
  };
}

export function addDebt(
  state: MonicaStoreState,
  input: {
    contactId: string;
    direction: DebtDirection;
    amount: number;
    currency?: string;
    reason: string;
    date?: string;
  },
  now: Date = new Date(),
): { state: MonicaStoreState; debt: Debt } {
  const debt: Debt = {
    id: createId('debt'),
    contactId: input.contactId,
    direction: input.direction,
    amount: Math.max(0, Math.round(input.amount * 100) / 100),
    currency: (input.currency ?? state.settings.defaultCurrency).trim() || 'USD',
    reason: input.reason.trim(),
    date: input.date?.trim() || formatIsoDate(now),
    settled: false,
    createdAt: now.toISOString(),
  };
  return {
    debt,
    state: {
      ...state,
      debts: [debt, ...state.debts],
    },
  };
}

export function toggleDebtSettled(state: MonicaStoreState, debtId: string): MonicaStoreState {
  return {
    ...state,
    debts: state.debts.map((d) => (d.id === debtId ? { ...d, settled: !d.settled } : d)),
  };
}

export function deleteDebt(state: MonicaStoreState, debtId: string): MonicaStoreState {
  return {
    ...state,
    debts: state.debts.filter((d) => d.id !== debtId),
  };
}

export interface NewJournalEntryInput {
  readonly date?: string;
  readonly title: string;
  readonly body: string;
  readonly mood?: JournalMood;
  readonly location?: string;
  readonly contactIds?: readonly string[];
}

export function addJournalEntry(
  state: MonicaStoreState,
  input: NewJournalEntryInput,
  now: Date = new Date(),
): { state: MonicaStoreState; entry: JournalEntry } {
  const nowIso = now.toISOString();
  const entry: JournalEntry = {
    id: createId('journal'),
    date: input.date?.trim() || formatIsoDate(now),
    title: input.title.trim() || 'Daily reflection',
    body: input.body.trim(),
    mood: input.mood ?? 'warm',
    location: (input.location ?? '').trim(),
    contactIds: [...new Set(input.contactIds ?? [])],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return {
    entry,
    state: {
      ...state,
      journal: [entry, ...state.journal].sort((a, b) => b.date.localeCompare(a.date)),
    },
  };
}

export function deleteJournalEntry(state: MonicaStoreState, entryId: string): MonicaStoreState {
  return {
    ...state,
    journal: state.journal.filter((j) => j.id !== entryId),
  };
}

export function updateVaultSettings(
  state: MonicaStoreState,
  patch: Partial<VaultSettings>,
): MonicaStoreState {
  return {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
    },
  };
}
