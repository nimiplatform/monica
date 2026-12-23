import { formatIsoDate } from './dates';
import { createEmptyMonicaState } from './preferences';
import type {
  CallActivity,
  CallActivityType,
  Contact,
  ContactTask,
  Debt,
  Gift,
  GiftStatus,
  IdentityTone,
  JournalEntry,
  MonicaStoreState,
  Note,
  Reminder,
  ReminderFrequency,
} from './types';

export const MONICA_CONFIRM_ACTION_HEADER = 'x-monica-confirm-action';
export const MONICA_CONFIRM_DELETE_VALUE = 'confirm-delete';

const TONES: readonly IdentityTone[] = ['indigo', 'sage', 'amber', 'violet', 'teal', 'rose'];

export class MonicaApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'MonicaApiError';
    this.status = status;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function extractIsoDate(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    return match ? match[1] : undefined;
  }
  const rec = asRecord(value);
  if (rec && typeof rec.date === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(rec.date.trim());
    return match ? match[1] : undefined;
  }
  return undefined;
}

function extractId(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(Math.trunc(raw));
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  return '';
}

function extractContactId(raw: Record<string, unknown>): string {
  if (raw.contact_id !== undefined && raw.contact_id !== null) {
    return extractId(raw.contact_id);
  }
  const contactObj = asRecord(raw.contact);
  if (contactObj && contactObj.id !== undefined) {
    return extractId(contactObj.id);
  }
  const attendees = asRecord(raw.attendees);
  if (attendees && Array.isArray(attendees.contacts) && attendees.contacts.length > 0) {
    const first = asRecord(attendees.contacts[0]);
    if (first?.id !== undefined) return extractId(first.id);
  }
  return '';
}

function mapMonicaFrequency(raw: unknown): ReminderFrequency {
  const s = asString(raw).toLowerCase();
  if (s === 'week' || s === 'weekly') return 'weekly';
  if (s === 'month' || s === 'monthly') return 'monthly';
  if (s === 'year' || s === 'yearly') return 'yearly';
  return 'once';
}

export function toMonicaFrequencyType(freq: ReminderFrequency): string {
  switch (freq) {
    case 'weekly':
      return 'week';
    case 'monthly':
      return 'month';
    case 'yearly':
      return 'year';
    default:
      return 'one_time';
  }
}

function mapMonicaGiftStatus(raw: Record<string, unknown>): GiftStatus {
  const statusStr = asString(raw.status).toLowerCase();
  if (statusStr === 'received') return 'received';
  if (statusStr === 'offered') return 'offered';
  if (statusStr === 'planned') return 'planned';
  if (raw.is_for_recipient === false) return 'received';
  return 'idea';
}

export function mapMonicaContact(raw: Record<string, unknown>, idx = 0): Contact {
  const id = extractId(raw.id);
  const info = asRecord(raw.information);
  const dates = asRecord(info?.dates);
  const career = asRecord(info?.career);
  const contactFields = Array.isArray(info?.contact_fields) ? info.contact_fields : [];

  let email = asString(raw.email);
  let phone = asString(raw.phone);
  for (const field of contactFields) {
    const f = asRecord(field);
    if (!f) continue;
    const typeName = asString(f.contact_field_type_name ?? asRecord(f.contact_field_type)?.name).toLowerCase();
    const content = asString(f.content);
    if (!email && typeName.includes('email') && content) email = content;
    if (!phone && (typeName.includes('phone') || typeName.includes('tel')) && content) phone = content;
  }

  const tagsArr = Array.isArray(raw.tags) ? raw.tags : [];
  const tags = tagsArr
    .map((t) => (typeof t === 'string' ? t.trim() : asString(asRecord(t)?.name)))
    .filter(Boolean);

  const foodPrefRaw = asString(info?.food_preferences ?? raw.food_preferences);
  const foodPreferences = foodPrefRaw
    ? foodPrefRaw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  const nowIso = new Date().toISOString();
  const createdAt = asString(raw.created_at) || nowIso;
  const updatedAt = asString(raw.updated_at) || createdAt;
  const birthday =
    extractIsoDate(dates?.birthdate)
    ?? extractIsoDate(raw.birthdate)
    ?? extractIsoDate(raw.birthday);

  const firstName = asString(raw.first_name) || asString(raw.complete_name) || 'Contact';
  const lastName = asString(raw.last_name);
  const tone = TONES[idx % TONES.length];

  return {
    id,
    firstName,
    lastName,
    nickname: asString(raw.nickname),
    pronouns: asString(raw.gender),
    relationshipToMe: tags[0] || 'Contact',
    category: 'friend',
    tone,
    favourite: raw.is_starred === true || raw.is_favourite === true,
    archived: raw.is_active === false || raw.is_archived === true,
    birthday,
    email,
    phone,
    location: asString(raw.city ?? raw.location),
    jobTitle: asString(career?.job ?? raw.job_title),
    company: asString(career?.company ?? raw.company),
    howWeMet: asString(asRecord(info?.how_you_met)?.general_information ?? raw.how_you_met),
    bio: asString(raw.description),
    foodPreferences,
    allergies: [],
    coffeeOrTea: '',
    pets: [],
    tags,
    lastViewedAt: updatedAt,
    createdAt,
    updatedAt,
  };
}

export function mapMonicaNote(raw: Record<string, unknown>): Note {
  const nowIso = new Date().toISOString();
  return {
    id: extractId(raw.id),
    contactId: extractContactId(raw),
    body: asString(raw.body),
    pinned: raw.is_favorited === true || raw.is_pinned === true,
    createdAt: asString(raw.created_at) || nowIso,
    updatedAt: asString(raw.updated_at) || nowIso,
  };
}

export function mapMonicaReminder(raw: Record<string, unknown>): Reminder {
  const nowIso = new Date().toISOString();
  const nextDate =
    extractIsoDate(raw.next_expected_date)
    ?? extractIsoDate(raw.initial_date)
    ?? formatIsoDate(new Date());
  return {
    id: extractId(raw.id),
    contactId: extractContactId(raw),
    title: asString(raw.title) || 'Reminder',
    nextDate,
    frequency: mapMonicaFrequency(raw.frequency_type),
    description: asString(raw.description),
    createdAt: asString(raw.created_at) || nowIso,
  };
}

export function mapMonicaActivity(raw: Record<string, unknown>): CallActivity {
  const nowIso = new Date().toISOString();
  const typeObj = asRecord(raw.activity_type);
  const rawTypeName = asString(typeObj?.name ?? raw.type).toLowerCase();
  let type: CallActivityType = 'event';
  if (rawTypeName.includes('call') || rawTypeName.includes('phone')) type = 'call';
  else if (rawTypeName.includes('coffee') || rawTypeName.includes('tea')) type = 'coffee';
  else if (rawTypeName.includes('dinner') || rawTypeName.includes('lunch') || rawTypeName.includes('meal')) type = 'dinner';
  else if (rawTypeName.includes('walk') || rawTypeName.includes('hike')) type = 'walk';
  else if (rawTypeName.includes('message') || rawTypeName.includes('email')) type = 'message';
  else if (rawTypeName.includes('visit')) type = 'visit';

  return {
    id: extractId(raw.id),
    contactId: extractContactId(raw),
    type,
    date: extractIsoDate(raw.happened_at) ?? formatIsoDate(new Date()),
    summary: asString(raw.summary) || 'Activity',
    details: asString(raw.description),
    emotion: 'Warm',
    initiatedBy: 'mutual',
    createdAt: asString(raw.created_at) || nowIso,
  };
}

export function mapMonicaTask(raw: Record<string, unknown>): ContactTask {
  const nowIso = new Date().toISOString();
  return {
    id: extractId(raw.id),
    contactId: extractContactId(raw),
    title: asString(raw.title) || 'Task',
    completed: raw.completed === true || raw.completed === 1,
    dueDate: extractIsoDate(raw.completed_at ?? raw.due_date),
    createdAt: asString(raw.created_at) || nowIso,
  };
}

export function mapMonicaJournalEntry(raw: Record<string, unknown>): JournalEntry {
  const nowIso = new Date().toISOString();
  return {
    id: extractId(raw.id),
    date: extractIsoDate(raw.date ?? raw.created_at) ?? formatIsoDate(new Date()),
    title: asString(raw.title) || 'Journal Entry',
    body: asString(raw.post ?? raw.body),
    mood: 'warm',
    location: '',
    contactIds: [],
    createdAt: asString(raw.created_at) || nowIso,
    updatedAt: asString(raw.updated_at) || nowIso,
  };
}

export function mapMonicaGift(raw: Record<string, unknown>): Gift {
  const nowIso = new Date().toISOString();
  const amount = raw.amount !== undefined && raw.amount !== null ? String(raw.amount) : '';
  return {
    id: extractId(raw.id),
    contactId: extractContactId(raw),
    title: asString(raw.name ?? raw.title) || 'Gift',
    status: mapMonicaGiftStatus(raw),
    occasion: asString(raw.occasion),
    estimatedPrice: amount,
    url: asString(raw.url),
    notes: asString(raw.comment ?? raw.notes),
    date: extractIsoDate(raw.date),
    createdAt: asString(raw.created_at) || nowIso,
  };
}

export function mapMonicaDebt(raw: Record<string, unknown>): Debt {
  const nowIso = new Date().toISOString();
  const inDebt = asString(raw.in_debt).toLowerCase();
  const amountVal =
    typeof raw.amount === 'number'
      ? raw.amount
      : Number.parseFloat(String(raw.amount ?? '0')) || 0;
  return {
    id: extractId(raw.id),
    contactId: extractContactId(raw),
    direction: inDebt === 'yes' ? 'i_owe' : 'they_owe',
    amount: Math.abs(amountVal),
    currency: asString(raw.currency) || 'USD',
    reason: asString(raw.reason) || 'Debt',
    date: extractIsoDate(raw.created_at) ?? formatIsoDate(new Date()),
    settled: asString(raw.status).toLowerCase() === 'complete',
    createdAt: asString(raw.created_at) || nowIso,
  };
}

async function fetchJson<T>(
  url: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<T> {
  const res = await fetchImpl(url, {
    ...init,
    headers: {
      accept: 'application/json',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
  let body: unknown = null;
  if (res.status !== 204) {
    try {
      body = await res.json();
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    const rec = asRecord(body);
    const errObj = asRecord(rec?.error);
    const msg =
      asString(rec?.error)
      || asString(errObj?.message)
      || asString(rec?.message)
      || `Monica API error (HTTP ${res.status})`;
    throw new MonicaApiError(msg, res.status);
  }
  return body as T;
}

function extractDataArray(envelope: unknown): Record<string, unknown>[] {
  if (Array.isArray(envelope)) {
    return envelope.filter((x): x is Record<string, unknown> => Boolean(asRecord(x)));
  }
  const rec = asRecord(envelope);
  if (rec && Array.isArray(rec.data)) {
    return rec.data.filter((x): x is Record<string, unknown> => Boolean(asRecord(x)));
  }
  return [];
}

function extractDataObject(envelope: unknown): Record<string, unknown> {
  const rec = asRecord(envelope);
  if (rec && asRecord(rec.data)) {
    return rec.data as Record<string, unknown>;
  }
  return rec ?? {};
}

async function fetchOptionalList(
  url: string,
  fetchImpl: typeof fetch,
): Promise<Record<string, unknown>[]> {
  try {
    const data = await fetchJson<unknown>(url, { method: 'GET' }, fetchImpl);
    return extractDataArray(data);
  } catch (err) {
    if (err instanceof MonicaApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function syncMonicaServerState(
  proxyBaseUrl: string,
  meta: { readonly vaultName: string; readonly ownerName: string },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<MonicaStoreState> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const [
    rawContacts,
    rawNotes,
    rawReminders,
    rawActivities,
    rawTasks,
    rawJournal,
    rawGifts,
    rawDebts,
  ] = await Promise.all([
    fetchJson<unknown>(`${base}/api/contacts?limit=100`, { method: 'GET' }, fetchImpl).then(
      extractDataArray,
    ),
    fetchOptionalList(`${base}/api/notes?limit=100`, fetchImpl),
    fetchOptionalList(`${base}/api/reminders?limit=100`, fetchImpl),
    fetchOptionalList(`${base}/api/activities?limit=100`, fetchImpl),
    fetchOptionalList(`${base}/api/tasks?limit=100`, fetchImpl),
    fetchOptionalList(`${base}/api/journal?limit=100`, fetchImpl),
    fetchOptionalList(`${base}/api/gifts?limit=100`, fetchImpl),
    fetchOptionalList(`${base}/api/debts?limit=100`, fetchImpl),
  ]);

  const empty = createEmptyMonicaState({
    vaultName: meta.vaultName,
    ownerName: meta.ownerName,
  });

  return {
    ...empty,
    contacts: rawContacts.map((c, idx) => mapMonicaContact(c, idx)),
    notes: rawNotes.map(mapMonicaNote),
    reminders: rawReminders.map(mapMonicaReminder),
    activities: rawActivities.map(mapMonicaActivity),
    tasks: rawTasks.map(mapMonicaTask),
    journal: rawJournal
      .map(mapMonicaJournalEntry)
      .sort((a, b) => b.date.localeCompare(a.date)),
    gifts: rawGifts.map(mapMonicaGift),
    debts: rawDebts.map(mapMonicaDebt),
  };
}

export async function searchMonicaContacts(
  proxyBaseUrl: string,
  query: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<readonly Contact[]> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const envelope = await fetchJson<unknown>(
    `${base}/api/contacts?query=${encodeURIComponent(query.trim())}&limit=50`,
    { method: 'GET' },
    fetchImpl,
  );
  return extractDataArray(envelope).map((c, idx) => mapMonicaContact(c, idx));
}

async function resolveMonicaGenderId(
  base: string,
  fetchImpl: typeof fetch,
): Promise<number> {
  const envelope = await fetchJson<unknown>(
    `${base}/api/genders?limit=50`,
    { method: 'GET' },
    fetchImpl,
  );
  const genders = extractDataArray(envelope);
  const neutral = genders.find((g) => asString(g.type).toUpperCase() === 'O');
  const picked = neutral ?? genders[0];
  const rawId = picked?.id;
  const numeric = typeof rawId === 'number' ? Math.trunc(rawId) : Number.parseInt(String(rawId ?? ''), 10);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new MonicaApiError('Monica account returned no valid gender entries from /api/genders.', 422);
  }
  return numeric;
}

async function resolveMonicaActivityTypeId(
  base: string,
  activityType: CallActivityType | undefined,
  fetchImpl: typeof fetch,
): Promise<number> {
  const envelope = await fetchJson<unknown>(
    `${base}/api/activitytypes?limit=50`,
    { method: 'GET' },
    fetchImpl,
  );
  const types = extractDataArray(envelope);
  const keywords: Record<CallActivityType, readonly string[]> = {
    call: ['call', 'phone', 'talked'],
    coffee: ['coffee', 'tea', 'cafe', 'drink'],
    dinner: ['dinner', 'lunch', 'restaurant', 'ate', 'meal', 'food'],
    walk: ['walk', 'hike', 'sport', 'outside'],
    message: ['message', 'email', 'talked'],
    visit: ['visit', 'home', 'hung out'],
    event: ['hung out', 'movie', 'event'],
  };
  const wanted = activityType ? keywords[activityType] : [];
  const matched =
    wanted.length > 0
      ? types.find((t) => {
          const name = asString(t.name).toLowerCase();
          return wanted.some((kw) => name.includes(kw));
        })
      : undefined;
  const picked = matched ?? types[0];
  const rawId = picked?.id;
  const numeric = typeof rawId === 'number' ? Math.trunc(rawId) : Number.parseInt(String(rawId ?? ''), 10);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new MonicaApiError(
      'Monica account returned no valid activity types from /api/activitytypes.',
      422,
    );
  }
  return numeric;
}

export async function createMonicaContact(
  proxyBaseUrl: string,
  input: {
    readonly firstName: string;
    readonly lastName?: string;
    readonly nickname?: string;
    readonly birthday?: string;
    readonly description?: string;
    readonly isStarred?: boolean;
  },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<Contact> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const genderId = await resolveMonicaGenderId(base, fetchImpl);
  const bdayParts = input.birthday ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.birthday) : null;
  const payload: Record<string, unknown> = {
    first_name: input.firstName.trim(),
    last_name: input.lastName?.trim() || null,
    nickname: input.nickname?.trim() || null,
    gender_id: genderId,
    is_birthdate_known: Boolean(bdayParts),
    ...(bdayParts
      ? {
          birthdate_year: Number.parseInt(bdayParts[1], 10),
          birthdate_month: Number.parseInt(bdayParts[2], 10),
          birthdate_day: Number.parseInt(bdayParts[3], 10),
        }
      : {}),
    is_deceased: false,
    is_deceased_date_known: false,
    ...(input.description ? { description: input.description } : {}),
    ...(input.isStarred !== undefined ? { is_starred: input.isStarred } : {}),
  };
  const envelope = await fetchJson<unknown>(
    `${base}/api/contacts`,
    { method: 'POST', body: JSON.stringify(payload) },
    fetchImpl,
  );
  return mapMonicaContact(extractDataObject(envelope));
}

export async function updateMonicaContact(
  proxyBaseUrl: string,
  contactId: string,
  input: {
    readonly firstName: string;
    readonly lastName?: string;
    readonly nickname?: string;
    readonly birthday?: string;
    readonly description?: string;
  },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<Contact> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const genderId = await resolveMonicaGenderId(base, fetchImpl);
  const bdayParts = input.birthday ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.birthday) : null;
  const payload: Record<string, unknown> = {
    first_name: input.firstName.trim(),
    last_name: input.lastName?.trim() || null,
    nickname: input.nickname?.trim() || null,
    gender_id: genderId,
    is_birthdate_known: Boolean(bdayParts),
    ...(bdayParts
      ? {
          birthdate_year: Number.parseInt(bdayParts[1], 10),
          birthdate_month: Number.parseInt(bdayParts[2], 10),
          birthdate_day: Number.parseInt(bdayParts[3], 10),
        }
      : {}),
    is_deceased: false,
    is_deceased_date_known: false,
    ...(input.description !== undefined ? { description: input.description } : {}),
  };
  const envelope = await fetchJson<unknown>(
    `${base}/api/contacts/${encodeURIComponent(contactId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    fetchImpl,
  );
  return mapMonicaContact(extractDataObject(envelope));
}

export async function deleteMonicaResource(
  proxyBaseUrl: string,
  resource: 'contacts' | 'notes' | 'reminders' | 'activities' | 'tasks' | 'journal' | 'gifts' | 'debts',
  id: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<void> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  await fetchJson<unknown>(
    `${base}/api/${resource}/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: {
        [MONICA_CONFIRM_ACTION_HEADER]: MONICA_CONFIRM_DELETE_VALUE,
      },
    },
    fetchImpl,
  );
}

export async function createMonicaNote(
  proxyBaseUrl: string,
  input: { readonly contactId: string; readonly body: string; readonly isFavorited?: boolean },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<Note> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const numericContactId = Number.parseInt(input.contactId, 10);
  const envelope = await fetchJson<unknown>(
    `${base}/api/notes`,
    {
      method: 'POST',
      body: JSON.stringify({
        body: input.body.trim(),
        contact_id: Number.isFinite(numericContactId) ? numericContactId : input.contactId,
        is_favorited: Boolean(input.isFavorited),
      }),
    },
    fetchImpl,
  );
  return mapMonicaNote(extractDataObject(envelope));
}

export async function createMonicaReminder(
  proxyBaseUrl: string,
  input: {
    readonly contactId: string;
    readonly title: string;
    readonly nextDate: string;
    readonly frequency: ReminderFrequency;
    readonly description?: string;
  },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<Reminder> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const numericContactId = Number.parseInt(input.contactId, 10);
  const envelope = await fetchJson<unknown>(
    `${base}/api/reminders`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim(),
        initial_date: input.nextDate,
        frequency_type: toMonicaFrequencyType(input.frequency),
        frequency_number: 1,
        contact_id: Number.isFinite(numericContactId) ? numericContactId : input.contactId,
        description: input.description?.trim() || null,
      }),
    },
    fetchImpl,
  );
  return mapMonicaReminder(extractDataObject(envelope));
}

export async function createMonicaActivity(
  proxyBaseUrl: string,
  input: {
    readonly contactId: string;
    readonly summary: string;
    readonly details?: string;
    readonly date: string;
    readonly type?: CallActivityType;
  },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<CallActivity> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const activityTypeId = await resolveMonicaActivityTypeId(base, input.type, fetchImpl);
  const numericContactId = Number.parseInt(input.contactId, 10);
  const envelope = await fetchJson<unknown>(
    `${base}/api/activities`,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.summary.trim(),
        description: input.details?.trim() || null,
        happened_at: input.date,
        activity_type_id: activityTypeId,
        contacts: [Number.isFinite(numericContactId) ? numericContactId : input.contactId],
      }),
    },
    fetchImpl,
  );
  return mapMonicaActivity(extractDataObject(envelope));
}

export async function createMonicaTask(
  proxyBaseUrl: string,
  input: { readonly contactId: string; readonly title: string; readonly description?: string },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<ContactTask> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const numericContactId = Number.parseInt(input.contactId, 10);
  const envelope = await fetchJson<unknown>(
    `${base}/api/tasks`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim(),
        description: input.description?.trim() || null,
        completed: 0,
        contact_id: Number.isFinite(numericContactId) ? numericContactId : input.contactId,
      }),
    },
    fetchImpl,
  );
  return mapMonicaTask(extractDataObject(envelope));
}

export async function updateMonicaTask(
  proxyBaseUrl: string,
  task: ContactTask,
  completed: boolean,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<ContactTask> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const numericContactId = Number.parseInt(task.contactId, 10);
  const envelope = await fetchJson<unknown>(
    `${base}/api/tasks/${encodeURIComponent(task.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        title: task.title,
        completed: completed ? 1 : 0,
        contact_id: Number.isFinite(numericContactId) ? numericContactId : task.contactId,
      }),
    },
    fetchImpl,
  );
  return mapMonicaTask(extractDataObject(envelope));
}

export async function createMonicaJournalEntry(
  proxyBaseUrl: string,
  input: { readonly title: string; readonly body: string },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<JournalEntry> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const envelope = await fetchJson<unknown>(
    `${base}/api/journal`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim() || 'Daily reflection',
        post: input.body.trim(),
      }),
    },
    fetchImpl,
  );
  return mapMonicaJournalEntry(extractDataObject(envelope));
}

export async function createMonicaGift(
  proxyBaseUrl: string,
  input: {
    readonly contactId: string;
    readonly title: string;
    readonly status?: GiftStatus;
    readonly notes?: string;
    readonly url?: string;
    readonly estimatedPrice?: string;
  },
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<Gift> {
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const numericContactId = Number.parseInt(input.contactId, 10);
  const envelope = await fetchJson<unknown>(
    `${base}/api/gifts`,
    {
      method: 'POST',
      body: JSON.stringify({
        contact_id: Number.isFinite(numericContactId) ? numericContactId : input.contactId,
        name: input.title.trim(),
        comment: input.notes?.trim() || null,
        url: input.url?.trim() || null,
        amount: input.estimatedPrice?.trim() || null,
        status: input.status ?? 'idea',
        is_for_recipient: input.status !== 'received',
      }),
    },
    fetchImpl,
  );
  return mapMonicaGift(extractDataObject(envelope));
}
