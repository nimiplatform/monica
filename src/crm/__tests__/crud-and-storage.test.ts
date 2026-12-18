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
import { createStarterState } from '../starterData';
import {
  exportVaultJson,
  loadMonicaState,
  MONICA_STORAGE_KEY,
  parseVaultJson,
  saveMonicaState,
} from '../storage';

describe('Monica CRM CRUD and localStorage persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('supports full contact CRUD, favourite/archive toggles, pets, relationships, and cascade delete', () => {
    const base = createStarterState(new Date(2026, 5, 10));

    const { state: s1, contact } = addContact(base, {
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

    const s6 = addRelationship(s5, contact.id, 'contact-elena', 'Book club co-hosts');
    expect(
      s6.relationships.some(
        (r) => r.fromContactId === contact.id && r.toContactId === 'contact-elena',
      ),
    ).toBe(true);

    // Archiving clears favourite
    const sArchived = toggleContactArchived(s6, contact.id);
    expect(sArchived.contacts.find((c) => c.id === contact.id)?.archived).toBe(true);
    expect(sArchived.contacts.find((c) => c.id === contact.id)?.favourite).toBe(false);

    // Add child entities then deleteContact cascades cleanly
    let s7 = addGift(s6, { contactId: contact.id, title: 'Book light' }).state;
    s7 = addActivity(s7, { contactId: contact.id, type: 'coffee', summary: 'Book swap' }).state;
    s7 = addNote(s7, contact.id, 'Loves Murakami').state;
    s7 = addTask(s7, contact.id, 'Return paperback').state;
    s7 = addDebt(s7, { contactId: contact.id, direction: 'i_owe', amount: 12, reason: 'Coffee' }).state;
    s7 = addJournalEntry(s7, {
      title: 'Book night',
      body: 'Great discussion',
      contactIds: [contact.id, 'contact-elena'],
    }).state;

    const afterDelete = deleteContact(s7, contact.id);
    expect(afterDelete.contacts.some((c) => c.id === contact.id)).toBe(false);
    expect(afterDelete.gifts.some((g) => g.contactId === contact.id)).toBe(false);
    expect(afterDelete.activities.some((a) => a.contactId === contact.id)).toBe(false);
    expect(afterDelete.notes.some((n) => n.contactId === contact.id)).toBe(false);
    expect(afterDelete.tasks.some((t) => t.contactId === contact.id)).toBe(false);
    expect(afterDelete.debts.some((d) => d.contactId === contact.id)).toBe(false);
    expect(afterDelete.relationships.some((r) => r.fromContactId === contact.id)).toBe(false);
    expect(afterDelete.journal[0]?.contactIds).toEqual(['contact-elena']);
  });

  it('supports gift CRUD, status cycling, task toggling, and debt settlement', () => {
    const base = createStarterState(new Date(2026, 5, 10));
    const { state: s1, gift } = addGift(base, {
      contactId: 'contact-marcus',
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
    const updated = s2.gifts.find((g) => g.id === gift.id);
    expect(updated?.status).toBe('offered');
    expect(updated?.date).toBe('2026-06-10');

    const s3 = deleteGift(s2, gift.id);
    expect(s3.gifts.some((g) => g.id === gift.id)).toBe(false);

    const taskState = toggleTaskCompleted(s3, 'task-clara-1');
    expect(taskState.tasks.find((t) => t.id === 'task-clara-1')?.completed).toBe(true);

    const debtState = toggleDebtSettled(taskState, 'debt-priya-1');
    expect(debtState.debts.find((d) => d.id === 'debt-priya-1')?.settled).toBe(true);
  });

  it('persists vault state in localStorage and validates JSON backup import/export', () => {
    const initial = loadMonicaState(new Date(2026, 5, 10));
    expect(initial.contacts.length).toBeGreaterThanOrEqual(6);
    expect(window.localStorage.getItem(MONICA_STORAGE_KEY)).toBeTruthy();

    const { state: mutated } = addContact(initial, { firstName: 'Samira', lastName: 'Haddad' });
    saveMonicaState(mutated);

    const reloaded = loadMonicaState(new Date(2026, 5, 10));
    expect(reloaded.contacts.some((c) => c.firstName === 'Samira')).toBe(true);

    const json = exportVaultJson(reloaded);
    const parsed = parseVaultJson(json);
    expect(parsed.contacts.length).toBe(reloaded.contacts.length);

    expect(() => parseVaultJson('{"version": 99}')).toThrow('Invalid Monica vault JSON');
  });
});
