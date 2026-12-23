import type { NimiAppIntegrationProvider, NimiIntegrationProviderOperation } from '@nimiplatform/sdk/app';
import { performDirectMonicaRequest, type MonicaConnectionStore } from './monica-proxy.js';

export const MONICA_CONTACTS_INTEGRATION_ID = 'io.github.nimiplatform.monica.contacts.v1';
export const MONICA_CONTACTS_DISPLAY_NAME = 'Monica · Personal CRM';
export const MONICA_LIST_UPCOMING_REMINDERS_OP = 'contacts.list_upcoming_reminders';

export interface MonicaCompanionReminderItem {
  readonly id: string;
  readonly contactId: string;
  readonly contactName: string;
  readonly title: string;
  readonly dueDate: string;
  readonly daysUntil: number;
  readonly frequency: string;
}

export interface ListUpcomingRemindersResult {
  readonly serverOrigin: string;
  readonly referenceDate: string;
  readonly daysAhead: number;
  readonly totalUpcoming: number;
  readonly reminders: readonly MonicaCompanionReminderItem[];
}

const INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    daysAhead: { type: 'integer', minimum: 1, maximum: 365 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    serverOrigin: { type: 'string' },
    referenceDate: { type: 'string' },
    daysAhead: { type: 'integer' },
    totalUpcoming: { type: 'integer' },
    reminders: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          contactId: { type: 'string' },
          contactName: { type: 'string' },
          title: { type: 'string' },
          dueDate: { type: 'string' },
          daysUntil: { type: 'integer' },
          frequency: { type: 'string' },
        },
        required: ['id', 'contactId', 'contactName', 'title', 'dueDate', 'daysUntil', 'frequency'],
      },
    },
  },
  required: ['serverOrigin', 'referenceDate', 'daysAhead', 'totalUpcoming', 'reminders'],
});

export const MONICA_COMPANION_OPERATIONS: readonly NimiIntegrationProviderOperation[] = Object.freeze([
  {
    name: MONICA_LIST_UPCOMING_REMINDERS_OP,
    displayName: 'List upcoming reminders from connected Monica server',
    description:
      'Read privacy-minimized upcoming reminders (title, date, contact name only — never emails, phones, or private notes) from the actively connected Monica server.',
    inputSchemaJson: INPUT_SCHEMA,
    outputSchemaJson: OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
]);

function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 9999;
  return Math.round((b - a) / 86_400_000);
}

function extractIsoDateOnly(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1] : null;
}

export async function queryLiveMonicaUpcomingReminders(
  store: MonicaConnectionStore,
  input: { readonly daysAhead?: number; readonly limit?: number } = {},
  referenceDate: Date = new Date(),
): Promise<ListUpcomingRemindersResult> {
  const info = store.getInfo();
  if (!info.connected || !info.serverUrl || !info.serverOrigin) {
    throw new Error('MONICA_NOT_CONNECTED');
  }
  const token = store.getTokenForOrigin(info.serverOrigin);
  if (!token) {
    throw new Error('MONICA_NOT_CONNECTED');
  }

  const daysAhead =
    typeof input.daysAhead === 'number' && Number.isFinite(input.daysAhead)
      ? Math.max(1, Math.min(365, Math.trunc(input.daysAhead)))
      : 30;
  const limit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.max(1, Math.min(100, Math.trunc(input.limit)))
      : 30;

  const resp = await performDirectMonicaRequest({
    url: `${info.serverUrl}/api/reminders?limit=100`,
    method: 'GET',
    token,
  });
  if (resp.status < 200 || resp.status >= 300) {
    throw new Error(`MONICA_UPSTREAM_HTTP_${resp.status}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(resp.body.toString('utf8')) as unknown;
  } catch {
    throw new Error('MONICA_INVALID_RESPONSE');
  }

  const list =
    parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).data)
      ? ((parsed as Record<string, unknown>).data as unknown[])
      : [];

  const referenceIso = formatUtcIsoDate(referenceDate);
  const upcoming: MonicaCompanionReminderItem[] = [];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const dueDate =
      extractIsoDateOnly(rec.next_expected_date)
      ?? extractIsoDateOnly(rec.initial_date);
    if (!dueDate) continue;
    const daysUntil = diffDaysIso(referenceIso, dueDate);
    if (daysUntil < 0 || daysUntil > daysAhead) continue;

    const contactObj =
      rec.contact && typeof rec.contact === 'object'
        ? (rec.contact as Record<string, unknown>)
        : null;
    const first = typeof contactObj?.first_name === 'string' ? contactObj.first_name.trim() : '';
    const last = typeof contactObj?.last_name === 'string' ? contactObj.last_name.trim() : '';
    const contactName =
      (typeof contactObj?.complete_name === 'string' && contactObj.complete_name.trim())
      || [first, last].filter(Boolean).join(' ')
      || 'Contact';

    const contactId = contactObj?.id !== undefined ? String(contactObj.id) : '';
    const freqType = typeof rec.frequency_type === 'string' ? rec.frequency_type : 'one_time';

    // Privacy-minimized output: NO email, NO phone, NO address, NO private notes
    upcoming.push({
      id: String(rec.id ?? ''),
      contactId,
      contactName,
      title: typeof rec.title === 'string' ? rec.title.trim() : 'Reminder',
      dueDate,
      daysUntil,
      frequency: freqType,
    });
  }

  upcoming.sort((a, b) => a.daysUntil - b.daysUntil);

  return {
    serverOrigin: info.serverOrigin,
    referenceDate: referenceIso,
    daysAhead,
    totalUpcoming: upcoming.length,
    reminders: upcoming.slice(0, limit),
  };
}

export class MonicaContactsCompanion {
  private readonly store: MonicaConnectionStore;
  private controller: AbortController | null = null;
  private runningPromise: Promise<void> | null = null;

  constructor(store: MonicaConnectionStore) {
    this.store = store;
  }

  start(provider: NimiAppIntegrationProvider): void {
    this.stop();
    const controller = new AbortController();
    this.controller = controller;
    this.runningPromise = this.serve(provider, controller.signal).catch(() => undefined);
  }

  stop(): void {
    this.controller?.abort();
    this.controller = null;
    this.runningPromise = null;
  }

  isRunning(): boolean {
    return this.controller !== null && !this.controller.signal.aborted;
  }

  private async serve(provider: NimiAppIntegrationProvider, signal: AbortSignal): Promise<void> {
    const target = await provider.registerProvider({
      integrationId: MONICA_CONTACTS_INTEGRATION_ID,
      displayName: MONICA_CONTACTS_DISPLAY_NAME,
      skill:
        'Read privacy-minimized upcoming personal reminders from the user’s connected Monica Personal CRM server.',
      operations: [...MONICA_COMPANION_OPERATIONS],
    });

    try {
      while (!signal.aborted) {
        let batch;
        try {
          batch = await provider.pollProvider({ waitMs: 25_000 });
        } catch {
          if (signal.aborted) break;
          await new Promise((resolve) => setTimeout(resolve, 1500));
          continue;
        }

        for (const call of batch.calls) {
          if (signal.aborted) return;
          let resultJson = '';
          let errorCode = '';
          try {
            if (call.targetRef !== target.targetRef) {
              throw new Error('MONICA_TARGET_MISMATCH');
            }
            if (call.operation !== MONICA_LIST_UPCOMING_REMINDERS_OP) {
              throw new Error('MONICA_UNSUPPORTED_OPERATION');
            }
            let parsedInput: Record<string, unknown> = {};
            if (call.inputJson && call.inputJson.trim()) {
              const raw = JSON.parse(call.inputJson) as unknown;
              if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
                throw new Error('MONICA_INVALID_INPUT');
              }
              parsedInput = raw as Record<string, unknown>;
            }
            const result = await queryLiveMonicaUpcomingReminders(this.store, {
              daysAhead:
                typeof parsedInput.daysAhead === 'number' ? parsedInput.daysAhead : undefined,
              limit: typeof parsedInput.limit === 'number' ? parsedInput.limit : undefined,
            });
            resultJson = JSON.stringify(result);
          } catch (cause) {
            resultJson = '';
            errorCode =
              cause instanceof Error && /^MONICA_[A-Z0-9_]+$/.test(cause.message)
                ? cause.message
                : 'MONICA_OPERATION_FAILED';
          }

          if (!signal.aborted) {
            await provider
              .completeProvider({
                callId: call.callId,
                resultJson,
                errorCode,
              })
              .catch(() => undefined);
          }
        }
      }
    } finally {
      await provider.unregisterProvider({ targetRef: target.targetRef }).catch(() => undefined);
    }
  }
}
