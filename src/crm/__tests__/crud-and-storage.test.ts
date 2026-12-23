import { beforeEach, describe, expect, it } from 'vitest';
import {
  addActivity,
  addContact,
  addDebt,
  addGift,
  addJournalEntry,
  addNote,
  addPetToContact,
  addRelationship,
  addTask,
  deleteContact,
  deleteGift,
  nextGiftStatus,
  removePetFromContact,
  toggleContactArchived,
  toggleContactFavourite,
  toggleDebtSettled,
  toggleTaskCompleted,
  updateContact,
  updateGiftStatus,
} from '../operations';
import {
  createEmptyMonicaState,
  LEGACY_MONICA_VAULT_STORAGE_KEY,
  loadThemePreference,
  MONICA_THEME_STORAGE_KEY,
  purgeLegacyPlaintextPiiCache,
  saveThemePreference,
} from '../preferences';

describe('Monica CRM operations and zero-plaintext-PII preferences', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('supports pure contact CRUD, favourite/archive toggles, pets, relationships, and cascade delete in memory', () => {
    const empty = createEmptyMonicaState();
    const { state: s0, contact: elena } = addContact(empty, {
      firstName: 'Elena',
      lastName: 'Rostova',
      relationshipToMe: 'Colleague',
    });

    const { state: s1, contact } = addContact(s0, {
      firstName: 'Nora',
      lastName: 'Lin',
      relationshipToMe: 'Book Club Friend',
      category: 'friend',
      foodPreferences: ['Dumplings', 'Jasmine tea'],
      allergies: ['Walnuts'],
      tags: ['Book Club'],
    });
    expect(contact.firstName).toBe('Nora');
    expect(s1.contacts[0]?.id).toBe(contact.id);

    const s2 = updateContact(s1, contact.id, { location: 'Eugene, OR' });
    expect(s2.contacts.find((c) => c.id === contact.id)?.location).toBe('Eugene, OR');

    const s3 = toggleContactFavourite(s2, contact.id);
    expect(s3.contacts.find((c) => c.id === contact.id)?.favourite).toBe(true);

    const s4 = addPetToContact(s3, contact.id, {
      name: 'Biscuit',
      species: 'Corgi',
      notes: 'Loves carrots',
    });
    const pet = s4.contacts.find((c) => c.id === contact.id)?.pets[0];
    expect(pet?.name).toBe('Biscuit');

    const s5 = removePetFromContact(s4, contact.id, pet!.id);
    expect(s5.contacts.find((c) => c.id === contact.id)?.pets).toHaveLength(0);

    const s6 = addRelationship(s5, contact.id, elena.id, 'Book club co-hosts');
    expect(
      s6.relationships.some(
        (r) => r.fromContactId === contact.id && r.toContactId === elena.id,
      ),
    ).toBe(true);

    // Archiving clears favourite
    const sArchived = toggleContactArchived(s6, contact.id);
    expect(sArchived.contacts.find((c) => c.id === contact.id)?.archived).toBe(true);
    expect(sArchived.contacts.find((c) => c.id === contact.id)?.favourite).toBe(false);

    let s7 = addGift(s6, { contactId: contact.id, title: 'Book light' }).state;
    s7 = addActivity(s7, { contactId: contact.id, type: 'coffee', summary: 'Book swap' }).state;
    s7 = addNote(s7, contact.id, 'Loves Murakami').state;
    s7 = addTask(s7, contact.id, 'Return paperback').state;
    s7 = addDebt(s7, { contactId: contact.id, direction: 'i_owe', amount: 12, reason: 'Coffee' }).state;
    s7 = addJournalEntry(s7, {
      title: 'Book night',
      body: 'Great discussion',
      contactIds: [contact.id, elena.id],
    }).state;

    const afterDelete = deleteContact(s7, contact.id);
    expect(afterDelete.contacts.some((c) => c.id === contact.id)).toBe(false);
    expect(afterDelete.gifts.some((g) => g.contactId === contact.id)).toBe(false);
    expect(afterDelete.activities.some((a) => a.contactId === contact.id)).toBe(false);
    expect(afterDelete.notes.some((n) => n.contactId === contact.id)).toBe(false);
    expect(afterDelete.tasks.some((t) => t.contactId === contact.id)).toBe(false);
    expect(afterDelete.debts.some((d) => d.contactId === contact.id)).toBe(false);
    expect(afterDelete.relationships.some((r) => r.fromContactId === contact.id)).toBe(false);
    expect(afterDelete.journal[0]?.contactIds).toEqual([elena.id]);
  });

  it('supports gift CRUD, status cycling, task toggling, and debt settlement', () => {
    const base = createEmptyMonicaState();
    const { state: s0, contact } = addContact(base, { firstName: 'Marcus' });
    const { state: s1, gift } = addGift(s0, {
      contactId: contact.id,
      title: 'Pour-over gooseneck kettle',
      status: 'idea',
      occasion: 'Birthday',
      estimatedPrice: '$79',
      notes: 'Matte black finish',
    });

    expect(gift.status).toBe('idea');
    expect(nextGiftStatus('idea')).toBe('planned');
    expect(nextGiftStatus('planned')).toBe('offered');
    expect(nextGiftStatus('offered')).toBe('received');
    expect(nextGiftStatus('received')).toBe('idea');

    const s2 = updateGiftStatus(s1, gift.id, 'offered', new Date(2026, 5, 10));
    expect(s2.gifts.find((g) => g.id === gift.id)?.status).toBe('offered');

    const s3 = deleteGift(s2, gift.id);
    expect(s3.gifts.some((g) => g.id === gift.id)).toBe(false);

    const { state: withTask, task } = addTask(s3, contact.id, 'Call Marcus');
    const taskState = toggleTaskCompleted(withTask, task.id);
    expect(taskState.tasks.find((t) => t.id === task.id)?.completed).toBe(true);

    const { state: withDebt, debt } = addDebt(taskState, {
      contactId: contact.id,
      direction: 'they_owe',
      amount: 25,
      reason: 'Concert tickets',
    });
    const debtState = toggleDebtSettled(withDebt, debt.id);
    expect(debtState.debts.find((d) => d.id === debt.id)?.settled).toBe(true);
  });

  it('stores ONLY non-PII theme preference and purges legacy plaintext PII vault keys', () => {
    window.localStorage.setItem(
      LEGACY_MONICA_VAULT_STORAGE_KEY,
      JSON.stringify({ contacts: [{ firstName: 'Secret', email: 'secret@example.com' }] }),
    );
    window.sessionStorage.setItem(LEGACY_MONICA_VAULT_STORAGE_KEY, 'legacy-pii');

    purgeLegacyPlaintextPiiCache();

    expect(window.localStorage.getItem(LEGACY_MONICA_VAULT_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(LEGACY_MONICA_VAULT_STORAGE_KEY)).toBeNull();

    expect(loadThemePreference()).toBe('auto');
    saveThemePreference('dark');
    expect(loadThemePreference()).toBe('dark');
    expect(window.localStorage.getItem(MONICA_THEME_STORAGE_KEY)).toBe('dark');
  });
});
