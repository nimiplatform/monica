import React, { useMemo, useState } from 'react';
import { Bell, Cake, Check, Gift, Plus, Trash2 } from 'lucide-react';
import { formatDisplayDate, formatIsoDate, formatRelativeDays, getUpcomingReminders } from '../crm/dates';
import {
  getContactFullName,
  type MonicaStoreState,
  type ReminderFrequency,
} from '../crm/types';

interface RemindersViewProps {
  state: MonicaStoreState;
  onSelectContact: (contactId: string) => void;
  onAddReminder: (input: {
    contactId: string;
    title: string;
    nextDate: string;
    frequency: ReminderFrequency;
    description: string;
  }) => void;
  onCompleteReminder: (reminderId: string) => void;
  onDeleteReminder: (reminderId: string) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  state,
  onSelectContact,
  onAddReminder,
  onCompleteReminder,
  onDeleteReminder,
}) => {
  const [windowDays, setWindowDays] = useState<number>(30);
  const [showAdd, setShowAdd] = useState(false);

  const activeContacts = useMemo(
    () => state.contacts.filter((c) => !c.archived),
    [state.contacts],
  );

  const [contactId, setContactId] = useState(activeContacts[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [nextDate, setNextDate] = useState(() => formatIsoDate(new Date()));
  const [frequency, setFrequency] = useState<ReminderFrequency>('once');
  const [description, setDescription] = useState('');

  const items = useMemo(
    () =>
      getUpcomingReminders(state, {
        daysAhead: windowDays,
        includeOverdueDays: 30,
        limit: 100,
      }),
    [state, windowDays],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = contactId || activeContacts[0]?.id;
    if (!targetId || !title.trim() || !nextDate) return;
    onAddReminder({
      contactId: targetId,
      title: title.trim(),
      nextDate,
      frequency,
      description: description.trim(),
    });
    setTitle('');
    setDescription('');
    setShowAdd(false);
  };

  return (
    <div data-testid="monica-reminders" className="mx-auto max-w-4xl space-y-5 px-6 py-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-ink">
            Birthdays & Reminders
          </h1>
          <p className="mt-0.5 text-[13.5px] text-muted">
            Never miss a birthday, anniversary, or small promise to check in.
          </p>
        </div>
        <button
          type="button"
          data-testid="reminders-add-btn"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-2 text-[13px] font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add reminder
        </button>
      </header>

      {showAdd && activeContacts.length > 0 && (
        <form
          data-testid="reminders-add-form"
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-hairline bg-card p-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Contact"
              value={contactId || activeContacts[0]?.id || ''}
              onChange={(e) => setContactId(e.target.value)}
              className="rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
            >
              {activeContacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {getContactFullName(c)}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              aria-label="Date"
              value={nextDate}
              onChange={(e) => setNextDate(e.target.value)}
              className="rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
            />
            <select
              aria-label="Frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as ReminderFrequency)}
              className="rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
            >
              <option value="once">One-time</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reminder title (e.g. Ask how the marathon went)"
            className="w-full rounded-lg border border-hairline bg-input px-3 py-2 text-[13.5px] text-ink placeholder:text-muted"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional context..."
            className="w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink placeholder:text-muted"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-action-primary px-3.5 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
            >
              Save reminder
            </button>
          </div>
        </form>
      )}

      {/* Timeframe chips */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { days: 7, label: 'Next 7 days' },
          { days: 30, label: 'Next 30 days' },
          { days: 90, label: 'Next 90 days' },
          { days: 365, label: 'Full year' },
        ].map((opt) => (
          <button
            key={opt.days}
            type="button"
            onClick={() => setWindowDays(opt.days)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              windowDays === opt.days
                ? 'bg-action-primary text-action-primary-text'
                : 'border border-hairline bg-card text-body hover:bg-hover'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-card p-10 text-center text-sm text-muted">
          No upcoming birthdays or reminders in this timeframe.
        </div>
      ) : (
        <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-card">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    item.kind === 'birthday'
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      : 'bg-warning-tint text-warning'
                  }`}
                >
                  {item.kind === 'birthday' ? (
                    <Cake className="h-4 w-4" />
                  ) : (
                    <Bell className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectContact(item.contactId)}
                      className="text-[14px] font-semibold text-ink hover:underline cursor-pointer text-left"
                    >
                      {item.title}
                    </button>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        item.daysUntil <= 7
                          ? 'bg-warning-tint text-warning'
                          : 'bg-sunken text-muted'
                      }`}
                    >
                      {formatRelativeDays(item.daysUntil)}
                    </span>
                    <span className="rounded-md bg-sunken px-1.5 py-0.5 text-[10.5px] capitalize text-muted">
                      {item.frequency}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {item.contactName} ({item.relationshipLabel}) ·{' '}
                    {formatDisplayDate(item.dueDate, true)}
                  </div>
                  {item.description && (
                    <p className="mt-1 text-[12.5px] text-body">{item.description}</p>
                  )}
                  {item.giftHints.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {item.giftHints.map((hint, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-full bg-success-tint px-2 py-0.5 text-[11px] font-medium text-success"
                        >
                          <Gift className="h-3 w-3" />
                          {hint}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {item.reminderId && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCompleteReminder(item.reminderId!)}
                    className="inline-flex items-center gap-1 rounded-lg border border-hairline px-2.5 py-1.5 text-xs font-medium text-body hover:bg-hover hover:text-ink cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {item.frequency === 'once' ? 'Complete' : 'Advance'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete reminder ${item.title}`}
                    onClick={() => onDeleteReminder(item.reminderId!)}
                    className="rounded-lg p-1.5 text-muted hover:bg-danger-tint hover:text-danger cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
