import { describe, expect, it } from 'vitest';
import {
  advanceDateByFrequency,
  computeCurrentAge,
  computeNextBirthdayOccurrence,
  computeNextReminderOccurrence,
  daysBetweenIso,
  getUpcomingReminders,
} from '../dates';
import {
  addContact,
  addGift,
  addReminder,
  completeOrAdvanceReminder,
  toggleContactArchived,
} from '../operations';
import { createEmptyMonicaState } from '../preferences';

describe('Monica dates, birthdays, and reminders engine', () => {
  it('computes birthday countdowns within the same year, on the exact day, and across year boundary', () => {
    const sameYear = computeNextBirthdayOccurrence('1994-06-20', '2026-06-15');
    expect(sameYear).toEqual({
      nextDate: '2026-06-20',
      daysUntil: 5,
      turningAge: 32,
    });

    const today = computeNextBirthdayOccurrence('1994-06-15', '2026-06-15');
    expect(today).toEqual({
      nextDate: '2026-06-15',
      daysUntil: 0,
      turningAge: 32,
    });

    const nextYear = computeNextBirthdayOccurrence('1991-01-05', '2026-12-28');
    expect(nextYear).toEqual({
      nextDate: '2027-01-05',
      daysUntil: 8,
      turningAge: 36,
    });
  });

  it('handles leap-day (Feb 29) birthdays cleanly on non-leap and leap years', () => {
    const nonLeap = computeNextBirthdayOccurrence('1996-02-29', '2026-02-20');
    expect(nonLeap).toEqual({
      nextDate: '2026-02-28',
      daysUntil: 8,
      turningAge: 30,
    });

    const leap = computeNextBirthdayOccurrence('1996-02-29', '2028-02-20');
    expect(leap).toEqual({
      nextDate: '2028-02-29',
      daysUntil: 9,
      turningAge: 32,
    });
  });

  it('computes current age accurately before and after birthday', () => {
    expect(computeCurrentAge('1994-06-20', '2026-06-19')).toBe(31);
    expect(computeCurrentAge('1994-06-20', '2026-06-20')).toBe(32);
    expect(daysBetweenIso('2026-02-27', '2026-03-02')).toBe(3);
  });

  it('advances recurring reminders with month-end clamping and excludes completed one-time reminders', () => {
    expect(advanceDateByFrequency('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advanceDateByFrequency('2026-05-01', 'weekly')).toBe('2026-05-08');
    expect(advanceDateByFrequency('2024-02-29', 'yearly')).toBe('2025-02-28');

    const rolled = computeNextReminderOccurrence(
      { nextDate: '2026-01-10', frequency: 'monthly' },
      '2026-03-15',
    );
    expect(rolled).toEqual({ dueDate: '2026-04-10', daysUntil: 26 });

    const doneOnce = computeNextReminderOccurrence(
      { nextDate: '2026-03-20', frequency: 'once', completedAt: '2026-03-15T10:00:00Z' },
      '2026-03-15',
    );
    expect(doneOnce).toBeNull();
  });

  it('merges upcoming birthdays & custom reminders, attaches active gift hints, and excludes archived contacts', () => {
    const ref = new Date(2026, 5, 10, 12, 0, 0); // 2026-06-10 local
    let state = createEmptyMonicaState();

    const addedActive = addContact(
      state,
      { firstName: 'Lin', lastName: 'Chen', birthday: '1994-06-15' },
      ref,
    );
    state = addedActive.state;

    const addedArchived = addContact(state, { firstName: 'Julian', lastName: 'Archive' }, ref);
    state = toggleContactArchived(addedArchived.state, addedArchived.contact.id);

    state = addGift(
      state,
      { contactId: addedActive.contact.id, title: 'Hand-thrown stoneware matcha bowl', status: 'idea' },
      ref,
    ).state;
    state = addGift(
      state,
      { contactId: addedActive.contact.id, title: 'Already gifted teapot', status: 'offered' },
      ref,
    ).state;

    const addedCustomRem = addReminder(
      state,
      {
        contactId: addedActive.contact.id,
        title: 'Return garden trimmer',
        nextDate: '2026-06-14',
        frequency: 'once',
      },
      ref,
    );
    state = addedCustomRem.state;

    state = addReminder(
      state,
      {
        contactId: addedArchived.contact.id,
        title: 'Archived contact reminder',
        nextDate: '2026-06-12',
        frequency: 'once',
      },
      ref,
    ).state;

    const upcoming = getUpcomingReminders(state, {
      referenceDate: ref,
      daysAhead: 30,
      includeBirthdays: true,
      includeGiftHints: true,
    });

    for (let i = 1; i < upcoming.length; i += 1) {
      expect(upcoming[i].daysUntil).toBeGreaterThanOrEqual(upcoming[i - 1].daysUntil);
    }

    expect(upcoming.some((u) => u.contactId === addedArchived.contact.id)).toBe(false);

    const bday = upcoming.find(
      (u) => u.contactId === addedActive.contact.id && u.kind === 'birthday',
    );
    expect(bday?.daysUntil).toBe(5);
    expect(bday?.giftHints.some((h) => h.includes('matcha bowl'))).toBe(true);
    expect(bday?.giftHints.some((h) => h.includes('Already gifted teapot'))).toBe(false);

    const afterComplete = completeOrAdvanceReminder(state, addedCustomRem.reminder.id, ref);
    const upcomingAfter = getUpcomingReminders(afterComplete, {
      referenceDate: ref,
      daysAhead: 30,
    });
    expect(upcomingAfter.some((u) => u.reminderId === addedCustomRem.reminder.id)).toBe(false);
  });
});
