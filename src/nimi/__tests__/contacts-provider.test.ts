import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createStarterState } from '../../crm/starterData';
import {
  dispatchMonicaContactsOperation,
  MONICA_CONTACTS_DISPLAY_NAME,
  MONICA_CONTACTS_INTEGRATION_ID,
  MONICA_CONTACTS_OPERATIONS,
  MONICA_LIST_UPCOMING_REMINDERS_OP,
  selectUpcomingRemindersPayload,
  serveMonicaContactsScope,
} from '../contacts-provider';

describe('Monica contacts.v1 cross-app integration provider', () => {
  it('declares contacts.list_upcoming_reminders as read-only with retryPolicy none and supportsCancel false', () => {
    expect(MONICA_CONTACTS_INTEGRATION_ID).toBe('io.github.nimiplatform.monica.contacts.v1');
    expect(MONICA_CONTACTS_DISPLAY_NAME).toBe('Monica · Personal CRM');
    expect(MONICA_CONTACTS_OPERATIONS).toHaveLength(1);
    const op = MONICA_CONTACTS_OPERATIONS[0];
    expect(op.name).toBe(MONICA_LIST_UPCOMING_REMINDERS_OP);
    expect(op.effect).toBe('read');
    expect(op.retryPolicy).toBe('none');
    expect(op.supportsCancel).toBe(false);
  });

  it('selects upcoming birthdays & reminders within N days with contact names & gift hints', () => {
    const ref = new Date(2026, 5, 10, 12, 0, 0);
    const state = createStarterState(ref);

    const payload = selectUpcomingRemindersPayload(state, { daysAhead: 15 }, ref);
    expect(payload.vaultName).toBe('Personal Vault');
    expect(payload.referenceDate).toBe('2026-06-10');
    expect(payload.daysAhead).toBe(15);
    expect(payload.reminders.length).toBeGreaterThan(0);
    expect(payload.reminders.every((r) => r.daysUntil >= 0 && r.daysUntil <= 15)).toBe(true);

    const claraBirthday = payload.reminders.find(
      (r) => r.contactId === 'contact-clara' && r.kind === 'birthday',
    );
    expect(claraBirthday).toBeDefined();
    expect(claraBirthday?.contactName).toBe('Clara Vance');
    expect(claraBirthday?.giftHints.length).toBeGreaterThan(0);

    // Optional flags: disable birthdays & gift hints
    const customOnly = selectUpcomingRemindersPayload(
      state,
      { daysAhead: 15, includeBirthdays: false, includeGiftHints: false },
      ref,
    );
    expect(customOnly.reminders.every((r) => r.kind === 'reminder')).toBe(true);
    expect(customOnly.reminders.every((r) => r.giftHints.length === 0)).toBe(true);
  });

  it('rejects unsupported operations and malformed JSON inputs cleanly', () => {
    const state = createStarterState(new Date(2026, 5, 10));
    expect(() =>
      dispatchMonicaContactsOperation(() => state, 'contacts.delete_all', '{}'),
    ).toThrow('MONICA_UNSUPPORTED_OPERATION');
    expect(() =>
      dispatchMonicaContactsOperation(() => state, MONICA_LIST_UPCOMING_REMINDERS_OP, '[]'),
    ).toThrow('MONICA_INVALID_INPUT');
    expect(() =>
      dispatchMonicaContactsOperation(() => state, MONICA_LIST_UPCOMING_REMINDERS_OP, '{bad'),
    ).toThrow('MONICA_INVALID_INPUT');
  });

  it('registers provider, serves contacts.list_upcoming_reminders, and unregisters cleanly on abort', async () => {
    const ref = new Date(2026, 5, 10, 12, 0, 0);
    const state = createStarterState(ref);
    const controller = new AbortController();
    let polls = 0;

    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn(async (input) => {
        expect(input.integrationId).toBe(MONICA_CONTACTS_INTEGRATION_ID);
        expect(input.displayName).toBe(MONICA_CONTACTS_DISPLAY_NAME);
        expect(input.operations[0]?.retryPolicy).toBe('none');
        expect(input.operations[0]?.supportsCancel).toBe(false);
        return {
          targetRef: 'iap_monica_test',
          integrationId: input.integrationId,
          displayName: input.displayName,
          kind: 'app',
          accountLabel: '',
          available: true,
          operations: [...input.operations],
          permittedOperations: [],
          skill: input.skill,
        };
      }),
      pollProvider: vi.fn(async () => {
        polls += 1;
        if (polls === 1) {
          return {
            calls: [
              {
                callId: 'call-monica-1',
                targetRef: 'iap_monica_test',
                operation: MONICA_LIST_UPCOMING_REMINDERS_OP,
                inputJson: JSON.stringify({ daysAhead: 20, limit: 10 }),
                consumerDisplayName: 'Test Consumer App',
                consumerRef: 'app_consumer_test',
                inputAssets: [],
              },
            ],
            canceledCallIds: [],
          };
        }
        controller.abort();
        return { calls: [], canceledCallIds: [] };
      }),
      completeProvider: vi.fn(async () => ({}) as never),
      unregisterProvider: vi.fn(async () => ({}) as never),
    };

    await serveMonicaContactsScope(provider, () => state, controller.signal, () => ref);

    expect(provider.registerProvider).toHaveBeenCalledTimes(1);
    expect(provider.completeProvider).toHaveBeenCalledTimes(1);
    const completed = vi.mocked(provider.completeProvider).mock.calls[0]?.[0];
    expect(completed?.errorCode).toBe('');
    const parsed = JSON.parse(completed?.resultJson ?? '{}') as {
      reminders: { contactName: string; giftHints: string[] }[];
      daysAhead: number;
    };
    expect(parsed.daysAhead).toBe(20);
    expect(parsed.reminders.length).toBeGreaterThan(0);
    expect(parsed.reminders.some((r) => r.contactName === 'Clara Vance')).toBe(true);
    expect(provider.unregisterProvider).toHaveBeenCalledWith({ targetRef: 'iap_monica_test' });
  });
});
