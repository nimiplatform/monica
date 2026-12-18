export type ContactCategory = 'family' | 'friend' | 'work' | 'community' | 'other';

export type IdentityTone = 'indigo' | 'sage' | 'amber' | 'violet' | 'teal' | 'rose';

export interface Pet {
  readonly id: string;
  readonly name: string;
  readonly species: string;
  readonly notes: string;
}

export interface Contact {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly nickname: string;
  readonly pronouns: string;
  readonly relationshipToMe: string;
  readonly category: ContactCategory;
  readonly tone: IdentityTone;
  readonly favourite: boolean;
  readonly archived: boolean;
  readonly birthday?: string; // YYYY-MM-DD
  readonly email: string;
  readonly phone: string;
  readonly location: string;
  readonly jobTitle: string;
  readonly company: string;
  readonly howWeMet: string;
  readonly bio: string;
  readonly foodPreferences: readonly string[];
  readonly allergies: readonly string[];
  readonly coffeeOrTea: string;
  readonly pets: readonly Pet[];
  readonly tags: readonly string[];
  readonly lastViewedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type CallActivityType =
  | 'call'
  | 'coffee'
  | 'dinner'
  | 'walk'
  | 'message'
  | 'visit'
  | 'event';

export type InteractionInitiator = 'me' | 'them' | 'mutual';

export interface CallActivity {
  readonly id: string;
  readonly contactId: string;
  readonly type: CallActivityType;
  readonly date: string; // YYYY-MM-DD
  readonly summary: string;
  readonly details: string;
  readonly emotion: string;
  readonly initiatedBy: InteractionInitiator;
  readonly createdAt: string;
}

export type ReminderFrequency = 'once' | 'weekly' | 'monthly' | 'yearly';

export interface Reminder {
  readonly id: string;
  readonly contactId: string;
  readonly title: string;
  readonly nextDate: string; // YYYY-MM-DD
  readonly frequency: ReminderFrequency;
  readonly description: string;
  readonly completedAt?: string;
  readonly createdAt: string;
}

export type GiftStatus = 'idea' | 'planned' | 'offered' | 'received';

export interface Gift {
  readonly id: string;
  readonly contactId: string;
  readonly title: string;
  readonly status: GiftStatus;
  readonly occasion: string;
  readonly estimatedPrice: string;
  readonly url: string;
  readonly notes: string;
  readonly date?: string; // YYYY-MM-DD
  readonly createdAt: string;
}

export interface Note {
  readonly id: string;
  readonly contactId: string;
  readonly body: string;
  readonly pinned: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ContactTask {
  readonly id: string;
  readonly contactId: string;
  readonly title: string;
  readonly completed: boolean;
  readonly dueDate?: string; // YYYY-MM-DD
  readonly createdAt: string;
}

export type DebtDirection = 'i_owe' | 'they_owe';

export interface Debt {
  readonly id: string;
  readonly contactId: string;
  readonly direction: DebtDirection;
  readonly amount: number;
  readonly currency: string;
  readonly reason: string;
  readonly date: string; // YYYY-MM-DD
  readonly settled: boolean;
  readonly createdAt: string;
}

export interface RelationshipEdge {
  readonly id: string;
  readonly fromContactId: string;
  readonly toContactId: string;
  readonly label: string;
}

export type JournalMood =
  | 'grateful'
  | 'warm'
  | 'joyful'
  | 'reflective'
  | 'tired'
  | 'milestone';

export interface JournalEntry {
  readonly id: string;
  readonly date: string; // YYYY-MM-DD
  readonly title: string;
  readonly body: string;
  readonly mood: JournalMood;
  readonly location: string;
  readonly contactIds: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type ThemePreference = 'auto' | 'light' | 'dark';

export interface VaultSettings {
  readonly vaultName: string;
  readonly ownerName: string;
  readonly theme: ThemePreference;
  readonly defaultCurrency: string;
}

export interface MonicaStoreState {
  readonly version: 1;
  readonly settings: VaultSettings;
  readonly contacts: readonly Contact[];
  readonly relationships: readonly RelationshipEdge[];
  readonly activities: readonly CallActivity[];
  readonly reminders: readonly Reminder[];
  readonly gifts: readonly Gift[];
  readonly notes: readonly Note[];
  readonly tasks: readonly ContactTask[];
  readonly debts: readonly Debt[];
  readonly journal: readonly JournalEntry[];
}

export interface UpcomingReminderItem {
  readonly id: string;
  readonly kind: 'birthday' | 'reminder';
  readonly contactId: string;
  readonly contactName: string;
  readonly relationshipLabel: string;
  readonly contactTone: IdentityTone;
  readonly title: string;
  readonly dueDate: string; // YYYY-MM-DD
  readonly daysUntil: number;
  readonly frequency: ReminderFrequency;
  readonly turningAge?: number;
  readonly description: string;
  readonly giftHints: readonly string[];
  readonly reminderId?: string;
}

export function getContactFullName(contact: Pick<Contact, 'firstName' | 'lastName'>): string {
  return `${contact.firstName} ${contact.lastName}`.trim();
}

export function getContactInitials(contact: Pick<Contact, 'firstName' | 'lastName'>): string {
  const first = contact.firstName.trim()[0] ?? '';
  const last = contact.lastName.trim()[0] ?? '';
  return (first + last).toUpperCase() || '?';
}
