import {
  getContactFullName,
  type MonicaStoreState,
  type Reminder,
  type ReminderFrequency,
  type UpcomingReminderItem,
} from './types';

export interface CalendarDate {
  readonly year: number;
  readonly month: number; // 1-12
  readonly day: number; // 1-31
}

const MS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatCalendarDate(c: CalendarDate): string {
  return `${String(c.year).padStart(4, '0')}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`;
}

export function parseIsoDate(iso: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

function toUtcEpochDay(c: CalendarDate): number {
  return Math.floor(Date.UTC(c.year, c.month - 1, c.day) / MS_PER_DAY);
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);
  if (!from || !to) return 0;
  return toUtcEpochDay(to) - toUtcEpochDay(from);
}

export function addDaysToIso(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatCalendarDate({
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  });
}

export function addMonthsToIso(iso: string, deltaMonths: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12 + 12) % 12 + 1;
  const clampedDay = Math.min(parsed.day, daysInMonth(nextYear, nextMonth));
  return formatCalendarDate({ year: nextYear, month: nextMonth, day: clampedDay });
}

export function addYearsToIso(iso: string, deltaYears: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const nextYear = parsed.year + deltaYears;
  const clampedDay = Math.min(parsed.day, daysInMonth(nextYear, parsed.month));
  return formatCalendarDate({ year: nextYear, month: parsed.month, day: clampedDay });
}

export function computeNextBirthdayOccurrence(
  birthdayIso: string,
  referenceIso: string,
): { nextDate: string; daysUntil: number; turningAge: number } | null {
  const bday = parseIsoDate(birthdayIso);
  const ref = parseIsoDate(referenceIso);
  if (!bday || !ref) return null;

  const makeForYear = (year: number): CalendarDate => ({
    year,
    month: bday.month,
    day: Math.min(bday.day, daysInMonth(year, bday.month)),
  });

  let candidate = makeForYear(ref.year);
  let daysUntil = toUtcEpochDay(candidate) - toUtcEpochDay(ref);
  if (daysUntil < 0) {
    candidate = makeForYear(ref.year + 1);
    daysUntil = toUtcEpochDay(candidate) - toUtcEpochDay(ref);
  }

  return {
    nextDate: formatCalendarDate(candidate),
    daysUntil,
    turningAge: Math.max(0, candidate.year - bday.year),
  };
}

export function computeCurrentAge(birthdayIso: string, referenceIso: string): number | null {
  const bday = parseIsoDate(birthdayIso);
  const ref = parseIsoDate(referenceIso);
  if (!bday || !ref) return null;
  let age = ref.year - bday.year;
  if (ref.month < bday.month || (ref.month === bday.month && ref.day < bday.day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function advanceDateByFrequency(iso: string, frequency: ReminderFrequency): string {
  switch (frequency) {
    case 'weekly':
      return addDaysToIso(iso, 7);
    case 'monthly':
      return addMonthsToIso(iso, 1);
    case 'yearly':
      return addYearsToIso(iso, 1);
    case 'once':
    default:
      return iso;
  }
}

export function computeNextReminderOccurrence(
  reminder: Pick<Reminder, 'nextDate' | 'frequency' | 'completedAt'>,
  referenceIso: string,
): { dueDate: string; daysUntil: number } | null {
  if (reminder.frequency === 'once' && reminder.completedAt) {
    return null;
  }
  const parsed = parseIsoDate(reminder.nextDate);
  if (!parsed) return null;

  let candidate = reminder.nextDate;
  let daysUntil = daysBetweenIso(referenceIso, candidate);

  // Recurring reminders whose stored date fell behind roll forward to their next occurrence
  // while preserving up to 7 days of overdue visibility if desired? For recurring schedules
  // stored in the past (> 7 days behind), roll forward to >= referenceIso.
  if (reminder.frequency !== 'once' && daysUntil < 0) {
    let guard = 0;
    while (daysUntil < 0 && guard < 1200) {
      candidate = advanceDateByFrequency(candidate, reminder.frequency);
      daysUntil = daysBetweenIso(referenceIso, candidate);
      guard += 1;
    }
  }

  return { dueDate: candidate, daysUntil };
}

export interface UpcomingRemindersQueryOptions {
  readonly referenceDate?: Date | string;
  readonly daysAhead?: number;
  readonly includeBirthdays?: boolean;
  readonly includeGiftHints?: boolean;
  readonly includeOverdueDays?: number;
  readonly limit?: number;
}

export function getUpcomingReminders(
  state: MonicaStoreState,
  options: UpcomingRemindersQueryOptions = {},
): UpcomingReminderItem[] {
  const referenceIso =
    typeof options.referenceDate === 'string'
      ? options.referenceDate
      : formatIsoDate(options.referenceDate ?? new Date());
  const daysAhead =
    typeof options.daysAhead === 'number' && Number.isFinite(options.daysAhead)
      ? Math.max(0, Math.min(365, Math.trunc(options.daysAhead)))
      : 30;
  const includeBirthdays = options.includeBirthdays !== false;
  const includeGiftHints = options.includeGiftHints !== false;
  const includeOverdueDays =
    typeof options.includeOverdueDays === 'number' && Number.isFinite(options.includeOverdueDays)
      ? Math.max(0, Math.trunc(options.includeOverdueDays))
      : 0;
  const limit =
    typeof options.limit === 'number' && Number.isFinite(options.limit)
      ? Math.max(1, Math.min(200, Math.trunc(options.limit)))
      : 100;

  const activeContacts = new Map(
    state.contacts.filter((c) => !c.archived).map((c) => [c.id, c]),
  );

  const giftHintsByContact = new Map<string, string[]>();
  if (includeGiftHints) {
    for (const gift of state.gifts) {
      if (gift.status === 'idea' || gift.status === 'planned') {
        const list = giftHintsByContact.get(gift.contactId) ?? [];
        const label = gift.estimatedPrice
          ? `${gift.title} (${gift.estimatedPrice})`
          : gift.title;
        list.push(label);
        giftHintsByContact.set(gift.contactId, list);
      }
    }
  }

  const items: UpcomingReminderItem[] = [];

  if (includeBirthdays) {
    for (const contact of activeContacts.values()) {
      if (!contact.birthday) continue;
      const next = computeNextBirthdayOccurrence(contact.birthday, referenceIso);
      if (!next) continue;
      if (next.daysUntil >= 0 && next.daysUntil <= daysAhead) {
        const name = getContactFullName(contact);
        items.push({
          id: `bday-${contact.id}-${next.nextDate}`,
          kind: 'birthday',
          contactId: contact.id,
          contactName: name,
          relationshipLabel: contact.relationshipToMe || contact.category,
          contactTone: contact.tone,
          title:
            next.turningAge > 0
              ? `${contact.firstName}'s Birthday (turning ${next.turningAge})`
              : `${contact.firstName}'s Birthday`,
          dueDate: next.nextDate,
          daysUntil: next.daysUntil,
          frequency: 'yearly',
          turningAge: next.turningAge > 0 ? next.turningAge : undefined,
          description: contact.foodPreferences.length > 0
            ? `Loves ${contact.foodPreferences.slice(0, 2).join(', ')}`
            : 'Annual birthday',
          giftHints: giftHintsByContact.get(contact.id) ?? [],
        });
      }
    }
  }

  for (const reminder of state.reminders) {
    const contact = activeContacts.get(reminder.contactId);
    if (!contact) continue;
    const next = computeNextReminderOccurrence(reminder, referenceIso);
    if (!next) continue;
    if (next.daysUntil >= -includeOverdueDays && next.daysUntil <= daysAhead) {
      items.push({
        id: reminder.id,
        kind: 'reminder',
        contactId: contact.id,
        contactName: getContactFullName(contact),
        relationshipLabel: contact.relationshipToMe || contact.category,
        contactTone: contact.tone,
        title: reminder.title,
        dueDate: next.dueDate,
        daysUntil: next.daysUntil,
        frequency: reminder.frequency,
        description: reminder.description,
        giftHints: giftHintsByContact.get(contact.id) ?? [],
        reminderId: reminder.id,
      });
    }
  }

  items.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    if (a.kind !== b.kind) return a.kind === 'birthday' ? -1 : 1;
    const nameCmp = a.contactName.localeCompare(b.contactName);
    if (nameCmp !== 0) return nameCmp;
    return a.title.localeCompare(b.title);
  });

  return items.slice(0, limit);
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatDisplayDate(iso: string, includeYear = true): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const monthLabel = SHORT_MONTHS[parsed.month - 1] ?? '';
  return includeYear
    ? `${monthLabel} ${parsed.day}, ${parsed.year}`
    : `${monthLabel} ${parsed.day}`;
}

export function formatRelativeDays(daysUntil: number): string {
  if (daysUntil === 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  if (daysUntil === -1) return 'Yesterday';
  if (daysUntil < 0) return `${Math.abs(daysUntil)}d overdue`;
  if (daysUntil <= 14) return `In ${daysUntil} days`;
  const weeks = Math.round(daysUntil / 7);
  if (daysUntil <= 45) return `In ${weeks} wks`;
  const months = Math.round(daysUntil / 30);
  return `In ${months} mo`;
}
