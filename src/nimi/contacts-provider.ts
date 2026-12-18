import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { formatIsoDate, getUpcomingReminders } from '../crm/dates';
import { loadMonicaState } from '../crm/storage';
import type { MonicaStoreState, ReminderFrequency } from '../crm/types';

export const MONICA_CONTACTS_INTEGRATION_ID = 'io.github.nimiplatform.monica.contacts.v1';
export const MONICA_CONTACTS_DISPLAY_NAME = 'Monica · Personal CRM';
export const MONICA_LIST_UPCOMING_REMINDERS_OP = 'contacts.list_upcoming_reminders';

export interface MonicaExportedUpcomingReminder {
  readonly id: string;
  readonly kind: 'birthday' | 'reminder';
  readonly contactId: string;
  readonly contactName: string;
  readonly relationshipLabel: string;
  readonly title: string;
  readonly dueDate: string;
  readonly daysUntil: number;
  readonly frequency: ReminderFrequency;
  readonly turningAge?: number;
  readonly description: string;
  readonly giftHints: readonly string[];
}

export interface ListUpcomingRemindersInput {
  readonly daysAhead?: number;
  readonly includeBirthdays?: boolean;
  readonly includeGiftHints?: boolean;
  readonly limit?: number;
}

export interface ListUpcomingRemindersOutput {
  readonly vaultName: string;
  readonly referenceDate: string;
  readonly daysAhead: number;
  readonly totalUpcoming: number;
  readonly reminders: readonly MonicaExportedUpcomingReminder[];
}

const LIST_UPCOMING_REMINDERS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    daysAhead: { type: 'integer', minimum: 1, maximum: 365 },
    includeBirthdays: { type: 'boolean' },
    includeGiftHints: { type: 'boolean' },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const LIST_UPCOMING_REMINDERS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    vaultName: { type: 'string' },
    referenceDate: { type: 'string' },
    daysAhead: { type: 'integer' },
    totalUpcoming: { type: 'integer' },
    reminders: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          kind: { type: 'string', enum: ['birthday', 'reminder'] },
          contactId: { type: 'string' },
          contactName: { type: 'string' },
          relationshipLabel: { type: 'string' },
          title: { type: 'string' },
          dueDate: { type: 'string' },
          daysUntil: { type: 'integer' },
          frequency: { type: 'string', enum: ['once', 'weekly', 'monthly', 'yearly'] },
          turningAge: { type: 'integer' },
          description: { type: 'string' },
          giftHints: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'id',
          'kind',
          'contactId',
          'contactName',
          'relationshipLabel',
          'title',
          'dueDate',
          'daysUntil',
          'frequency',
          'description',
          'giftHints',
        ],
      },
    },
  },
  required: ['vaultName', 'referenceDate', 'daysAhead', 'totalUpcoming', 'reminders'],
});

export const MONICA_CONTACTS_OPERATIONS: readonly NimiIntegrationProviderOperation[] = Object.freeze([
  {
    name: MONICA_LIST_UPCOMING_REMINDERS_OP,
    displayName: 'List upcoming birthdays & reminders',
    description:
      'Read upcoming birthdays and custom personal reminders within N days from Monica, including contact names, relationships, and saved gift hints.',
    inputSchemaJson: LIST_UPCOMING_REMINDERS_INPUT_SCHEMA,
    outputSchemaJson: LIST_UPCOMING_REMINDERS_OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
]);

export function selectUpcomingRemindersPayload(
  state: MonicaStoreState,
  input: ListUpcomingRemindersInput = {},
  referenceDate: Date = new Date(),
): ListUpcomingRemindersOutput {
  const rawDays =
    typeof input.daysAhead === 'number' && Number.isFinite(input.daysAhead)
      ? Math.trunc(input.daysAhead)
      : 30;
  const daysAhead = Math.max(1, Math.min(365, rawDays));

  const rawLimit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.trunc(input.limit)
      : 30;
  const limit = Math.max(1, Math.min(100, rawLimit));

  const includeBirthdays = input.includeBirthdays !== false;
  const includeGiftHints = input.includeGiftHints !== false;
  const referenceIso = formatIsoDate(referenceDate);

  const allMatches = getUpcomingReminders(state, {
    referenceDate: referenceIso,
    daysAhead,
    includeBirthdays,
    includeGiftHints,
    includeOverdueDays: 0,
    limit: 200,
  });

  const reminders: MonicaExportedUpcomingReminder[] = allMatches.slice(0, limit).map((item) => ({
    id: item.id,
    kind: item.kind,
    contactId: item.contactId,
    contactName: item.contactName,
    relationshipLabel: item.relationshipLabel,
    title: item.title,
    dueDate: item.dueDate,
    daysUntil: item.daysUntil,
    frequency: item.frequency,
    ...(item.turningAge !== undefined ? { turningAge: item.turningAge } : {}),
    description: item.description,
    giftHints: [...item.giftHints],
  }));

  return {
    vaultName: state.settings.vaultName,
    referenceDate: referenceIso,
    daysAhead,
    totalUpcoming: allMatches.length,
    reminders,
  };
}

export function dispatchMonicaContactsOperation(
  readState: () => MonicaStoreState,
  operation: string,
  inputJson: string,
  referenceDate: Date = new Date(),
): unknown {
  if (operation !== MONICA_LIST_UPCOMING_REMINDERS_OP) {
    throw new Error('MONICA_UNSUPPORTED_OPERATION');
  }

  let parsed: unknown = {};
  if (inputJson && inputJson.trim().length > 0) {
    try {
      parsed = JSON.parse(inputJson) as unknown;
    } catch {
      throw new Error('MONICA_INVALID_INPUT');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('MONICA_INVALID_INPUT');
  }

  const obj = parsed as Record<string, unknown>;
  return selectUpcomingRemindersPayload(
    readState(),
    {
      daysAhead: typeof obj.daysAhead === 'number' ? obj.daysAhead : undefined,
      includeBirthdays:
        typeof obj.includeBirthdays === 'boolean' ? obj.includeBirthdays : undefined,
      includeGiftHints:
        typeof obj.includeGiftHints === 'boolean' ? obj.includeGiftHints : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    },
    referenceDate,
  );
}

export async function serveMonicaContactsScope(
  provider: NimiAppIntegrationProvider,
  readState: () => MonicaStoreState,
  signal: AbortSignal,
  getReferenceDate: () => Date = () => new Date(),
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: MONICA_CONTACTS_INTEGRATION_ID,
    displayName: MONICA_CONTACTS_DISPLAY_NAME,
    skill:
      'Read upcoming birthdays, personal reminders, contact names, and saved gift hints from Monica Personal CRM.',
    operations: [...MONICA_CONTACTS_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25000 });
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
          const payload = dispatchMonicaContactsOperation(
            readState,
            call.operation,
            call.inputJson,
            getReferenceDate(),
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^MONICA_[A-Z_]+$/.test(cause.message)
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
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers Monica as a local
 * `integration.provide` provider whenever the Runtime scope is connected.
 * Never opens Nimi Center or interrupts local guest browsing.
 */
export function attachMonicaContactsProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readState?: () => MonicaStoreState;
    readonly getReferenceDate?: () => Date;
  } = {},
): () => void {
  const readState = options.readState ?? (() => loadMonicaState());
  const getReferenceDate = options.getReferenceDate ?? (() => new Date());
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const candidate = (
      scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
    ).integration;
    if (
      !candidate ||
      typeof candidate.registerProvider !== 'function' ||
      typeof candidate.pollProvider !== 'function' ||
      typeof candidate.completeProvider !== 'function' ||
      typeof candidate.unregisterProvider !== 'function'
    ) {
      return;
    }

    const provider = candidate as NimiAppIntegrationProvider;
    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveMonicaContactsScope(provider, readState, controller.signal, getReferenceDate)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
