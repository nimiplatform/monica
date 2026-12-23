import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Gift,
  MessageSquare,
  NotebookPen,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { formatDisplayDate, getUpcomingReminders } from '../crm/dates';
import {
  getContactFullName,
  type CallActivityType,
  type InteractionInitiator,
  type MonicaStoreState,
  type ReminderFrequency,
} from '../crm/types';
import {
  streamCatchUpExtract,
  streamGiftIdeas,
  streamMessageDraft,
  type MessageDraftTone,
  type ParsedCatchUpExtraction,
  type ParsedGiftSuggestion,
  type ParsedMessageDraft,
} from '../nimi/coach';

export type CoachDrawerTab = 'gifts' | 'message' | 'extract';

interface AiCoachDrawerProps {
  open: boolean;
  initialTab?: CoachDrawerTab;
  initialContactId?: string | null;
  state: MonicaStoreState;
  onClose: () => void;
  onSaveGiftIdea: (input: {
    contactId: string;
    title: string;
    occasion: string;
    estimatedPrice: string;
    notes: string;
  }) => void;
  onLogActivity: (input: {
    contactId: string;
    type: CallActivityType;
    date: string;
    summary: string;
    details: string;
    emotion: string;
    initiatedBy: InteractionInitiator;
  }) => void;
  onSaveReminder: (input: {
    contactId: string;
    title: string;
    nextDate: string;
    frequency: ReminderFrequency;
    description: string;
  }) => void;
}

export const AiCoachDrawer: React.FC<AiCoachDrawerProps> = ({
  open,
  initialTab = 'gifts',
  initialContactId,
  state,
  onClose,
  onSaveGiftIdea,
  onLogActivity,
  onSaveReminder,
}) => {
  const activeContacts = useMemo(
    () => state.contacts.filter((c) => !c.archived),
    [state.contacts],
  );

  const [tab, setTab] = useState<CoachDrawerTab>(initialTab);
  const [selectedContactId, setSelectedContactId] = useState<string>(
    initialContactId ?? activeContacts[0]?.id ?? '',
  );

  // Gift ideas state
  const [giftOccasion, setGiftOccasion] = useState('Birthday');
  const [giftBudget, setGiftBudget] = useState('$30–$75');
  const [giftSuggestions, setGiftSuggestions] = useState<ParsedGiftSuggestion[]>([]);
  const [savedGiftTitles, setSavedGiftTitles] = useState<Set<string>>(new Set());

  // Message draft state
  const [msgOccasion, setMsgOccasion] = useState('Warm birthday wish');
  const [msgTone, setMsgTone] = useState<MessageDraftTone>('warm-casual');
  const [msgExtra, setMsgExtra] = useState('');
  const [draftedMessage, setDraftedMessage] = useState<ParsedMessageDraft | null>(null);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [loggedOutreach, setLoggedOutreach] = useState(false);

  // Catch-up extract state
  const [rawCatchUp, setRawCatchUp] = useState('');
  const [extracted, setExtracted] = useState<ParsedCatchUpExtraction | null>(null);
  const [loggedExtractedAct, setLoggedExtractedAct] = useState(false);
  const [savedExtractedRem, setSavedExtractedRem] = useState(false);
  const [savedExtractedGift, setSavedExtractedGift] = useState(false);

  // Shared streaming state
  const [streaming, setStreaming] = useState(false);
  const [streamPreview, setStreamPreview] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      if (initialContactId) {
        setSelectedContactId(initialContactId);
      } else if (!selectedContactId && activeContacts[0]) {
        setSelectedContactId(activeContacts[0].id);
      }
    } else {
      abortRef.current?.abort();
      abortRef.current = null;
      setStreaming(false);
    }
  }, [open, initialTab, initialContactId, activeContacts, selectedContactId]);

  const contact = useMemo(
    () => activeContacts.find((c) => c.id === selectedContactId) ?? activeContacts[0] ?? null,
    [activeContacts, selectedContactId],
  );

  const contactGifts = useMemo(
    () => (contact ? state.gifts.filter((g) => g.contactId === contact.id) : []),
    [state.gifts, contact],
  );
  const contactActivities = useMemo(
    () => (contact ? state.activities.filter((a) => a.contactId === contact.id) : []),
    [state.activities, contact],
  );
  const contactNotes = useMemo(
    () => (contact ? state.notes.filter((n) => n.contactId === contact.id) : []),
    [state.notes, contact],
  );
  const contactUpcoming = useMemo(
    () =>
      contact
        ? getUpcomingReminders(state, { daysAhead: 90 }).filter(
            (r) => r.contactId === contact.id,
          )
        : [],
    [state, contact],
  );

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleRunGifts = async () => {
    if (!contact || streaming) return;
    setErrorMessage(null);
    setStreamPreview('');
    setGiftSuggestions([]);
    setSavedGiftTitles(new Set());
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    const outcome = await streamGiftIdeas({
      contact,
      existingGifts: contactGifts,
      recentActivities: contactActivities,
      notes: contactNotes,
      occasion: giftOccasion,
      budget: giftBudget,
      signal: controller.signal,
      onDelta: (_delta, acc) => setStreamPreview(acc),
    });

    setStreaming(false);
    abortRef.current = null;

    if (outcome.status === 'completed') {
      setGiftSuggestions(outcome.data);
      setStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
    // Note: on 'connection-required', <nimi-shell> automatically opens Nimi Center — stay clean.
  };

  const handleRunMessage = async () => {
    if (!contact || streaming) return;
    setErrorMessage(null);
    setStreamPreview('');
    setDraftedMessage(null);
    setCopiedMessage(false);
    setLoggedOutreach(false);
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    const outcome = await streamMessageDraft({
      contact,
      recentActivities: contactActivities,
      upcomingReminders: contactUpcoming,
      occasion: msgOccasion,
      tone: msgTone,
      extraContext: msgExtra,
      signal: controller.signal,
      onDelta: (_delta, acc) => setStreamPreview(acc),
    });

    setStreaming(false);
    abortRef.current = null;

    if (outcome.status === 'completed') {
      setDraftedMessage(outcome.data);
      setStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
  };

  const handleRunExtract = async () => {
    if (!contact || !rawCatchUp.trim() || streaming) return;
    setErrorMessage(null);
    setStreamPreview('');
    setExtracted(null);
    setLoggedExtractedAct(false);
    setSavedExtractedRem(false);
    setSavedExtractedGift(false);
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    const outcome = await streamCatchUpExtract({
      contact,
      rawNote: rawCatchUp.trim(),
      signal: controller.signal,
      onDelta: (_delta, acc) => setStreamPreview(acc),
    });

    setStreaming(false);
    abortRef.current = null;

    if (outcome.status === 'completed') {
      setExtracted(outcome.data);
      setStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
  };

  if (!open) return null;

  return (
    <div
      data-testid="ai-coach-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="AI Relationship and Gift Coach"
      className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-[1px]"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-hairline bg-card shadow-2xl">
        {/* Drawer header */}
        <div className="border-b border-hairline px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
                <Sparkles className="h-4 w-4 text-warning" />
                AI Relationship &amp; Gift Coach
              </h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Privacy notice: Only selected relationship notes &amp; preferences (never emails,
                phone numbers, or addresses) are sent on demand to Nimi Runtime. Nothing is cached
                to disk.
              </p>
            </div>
            <button
              type="button"
              data-testid="ai-coach-close-btn"
              onClick={onClose}
              aria-label="Close AI Coach"
              className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Model pill lives ONLY inside this on-demand AI Coach drawer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Grounded contact"
              data-testid="coach-contact-select"
              value={contact?.id ?? ''}
              onChange={(e) => setSelectedContactId(e.target.value)}
              className="rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs font-medium text-ink"
            >
              {activeContacts.map((c) => (
                <option key={c.id} value={c.id}>
                  For: {getContactFullName(c)} ({c.relationshipToMe})
                </option>
              ))}
            </select>
            <nimi-model-pill slot-id="companion" />
          </div>

          {/* Coach mode tabs */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-sunken p-1">
            <button
              type="button"
              data-testid="coach-tab-gifts"
              onClick={() => setTab('gifts')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'gifts' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              <Gift className="h-3.5 w-3.5" />
              Gift Ideas
            </button>
            <button
              type="button"
              data-testid="coach-tab-message"
              onClick={() => setTab('message')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'message' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Message
            </button>
            <button
              type="button"
              data-testid="coach-tab-extract"
              onClick={() => setTab('extract')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'extract' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              <NotebookPen className="h-3.5 w-3.5" />
              Catch-Up
            </button>
          </div>
        </div>

        {/* Drawer body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {!contact ? (
            <p className="text-sm text-muted">Add a contact first to use the AI Coach.</p>
          ) : (
            <>
              {/* Context strip */}
              <div className="rounded-lg bg-sunken/70 px-3 py-2 text-[11.5px] text-body">
                Grounded in <strong className="text-ink">{getContactFullName(contact)}</strong>
                {contact.foodPreferences.length > 0
                  ? ` · loves ${contact.foodPreferences.slice(0, 2).join(', ')}`
                  : ''}
                {contact.allergies.length > 0
                  ? ` · avoids ${contact.allergies.join(', ')}`
                  : ''}
                {contact.pets.length > 0
                  ? ` · pet: ${contact.pets[0].name}`
                  : ''}
              </div>

              {tab === 'gifts' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="text-xs font-medium text-body">
                      Occasion
                      <input
                        type="text"
                        value={giftOccasion}
                        onChange={(e) => setGiftOccasion(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                      />
                    </label>
                    <label className="text-xs font-medium text-body">
                      Budget
                      <input
                        type="text"
                        value={giftBudget}
                        onChange={(e) => setGiftBudget(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="coach-run-gifts-btn"
                      disabled={streaming}
                      onClick={() => void handleRunGifts()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-2 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {streaming ? 'Brainstorming...' : 'Brainstorm thoughtful gifts'}
                    </button>
                    {streaming && (
                      <button
                        type="button"
                        onClick={stopGeneration}
                        className="inline-flex items-center gap-1 rounded-lg border border-hairline px-3 py-2 text-xs text-body hover:bg-hover cursor-pointer"
                      >
                        <Square className="h-3 w-3" />
                        Stop
                      </button>
                    )}
                  </div>

                  {giftSuggestions.length > 0 && (
                    <div className="space-y-2.5">
                      {giftSuggestions.map((g, idx) => {
                        const isSaved = savedGiftTitles.has(g.title);
                        return (
                          <div
                            key={`${g.title}-${idx}`}
                            data-testid={`coach-gift-suggestion-${idx}`}
                            className="rounded-xl border border-hairline bg-sunken/40 p-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-[13.5px] font-semibold text-ink">
                                  {g.title}
                                </div>
                                <div className="mt-0.5 text-[11.5px] text-muted">
                                  {g.occasion}
                                  {g.estimatedPrice ? ` · ${g.estimatedPrice}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                data-testid="coach-save-gift-btn"
                                disabled={isSaved}
                                onClick={() => {
                                  onSaveGiftIdea({
                                    contactId: contact.id,
                                    title: g.title,
                                    occasion: g.occasion,
                                    estimatedPrice: g.estimatedPrice,
                                    notes: g.reason,
                                  });
                                  setSavedGiftTitles((prev) => new Set(prev).add(g.title));
                                }}
                                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer ${
                                  isSaved
                                    ? 'bg-success-tint text-success'
                                    : 'bg-action-primary text-action-primary-text hover:bg-action-primary-hover'
                                }`}
                              >
                                {isSaved ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    Saved
                                  </>
                                ) : (
                                  <>
                                    <Gift className="h-3 w-3" />
                                    Save to Gift List
                                  </>
                                )}
                              </button>
                            </div>
                            {g.reason && (
                              <p className="mt-2 text-xs leading-relaxed text-body">{g.reason}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'message' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="text-xs font-medium text-body">
                      Occasion
                      <input
                        type="text"
                        value={msgOccasion}
                        onChange={(e) => setMsgOccasion(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                      />
                    </label>
                    <label className="text-xs font-medium text-body">
                      Tone
                      <select
                        value={msgTone}
                        onChange={(e) => setMsgTone(e.target.value as MessageDraftTone)}
                        className="mt-1 w-full rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                      >
                        <option value="warm-casual">Warm &amp; Casual</option>
                        <option value="heartfelt">Heartfelt</option>
                        <option value="short-text">Short Text</option>
                        <option value="thoughtful-note">Thoughtful Card Note</option>
                      </select>
                    </label>
                  </div>
                  <label className="block text-xs font-medium text-body">
                    Detail to include (optional)
                    <input
                      type="text"
                      value={msgExtra}
                      onChange={(e) => setMsgExtra(e.target.value)}
                      placeholder="e.g. Offer to take them out for matcha next weekend"
                      className="mt-1 w-full rounded-lg border border-hairline bg-input px-2.5 py-1.5 text-xs text-ink"
                    />
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="coach-run-message-btn"
                      disabled={streaming}
                      onClick={() => void handleRunMessage()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-2 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {streaming ? 'Drafting...' : 'Draft personal message'}
                    </button>
                    {streaming && (
                      <button
                        type="button"
                        onClick={stopGeneration}
                        className="inline-flex items-center gap-1 rounded-lg border border-hairline px-3 py-2 text-xs text-body hover:bg-hover cursor-pointer"
                      >
                        <Square className="h-3 w-3" />
                        Stop
                      </button>
                    )}
                  </div>

                  {draftedMessage && (
                    <div
                      data-testid="coach-message-result"
                      className="space-y-3 rounded-xl border border-hairline bg-sunken/40 p-4"
                    >
                      {draftedMessage.subject && (
                        <div className="text-xs font-semibold text-ink">
                          Subject: {draftedMessage.subject}
                        </div>
                      )}
                      <p className="whitespace-pre-line text-[13px] leading-relaxed text-body">
                        {draftedMessage.body}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(draftedMessage.body).catch(() => undefined);
                            setCopiedMessage(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-card px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-hover cursor-pointer"
                        >
                          {copiedMessage ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-success" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy message
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={loggedOutreach}
                          onClick={() => {
                            onLogActivity({
                              contactId: contact.id,
                              type: 'message',
                              date: new Date().toISOString().slice(0, 10),
                              summary: msgOccasion.trim() || `Sent note to ${contact.firstName}`,
                              details: draftedMessage.body,
                              emotion: 'Warm',
                              initiatedBy: 'me',
                            });
                            setLoggedOutreach(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-action-primary px-2.5 py-1.5 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover disabled:opacity-60 cursor-pointer"
                        >
                          {loggedOutreach ? 'Logged ✓' : 'Log as outreach'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'extract' && (
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-body">
                    Paste a quick catch-up note or voice transcript
                    <textarea
                      rows={4}
                      data-testid="coach-extract-input"
                      value={rawCatchUp}
                      onChange={(e) => setRawCatchUp(e.target.value)}
                      placeholder={`e.g. Grabbed coffee with ${contact.firstName} today — they mentioned visiting Kyoto in October and wanting a compact travel tripod. Remind me next Friday to send my Kyoto cafe map.`}
                      className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-2 text-[13px] text-ink"
                    />
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="coach-run-extract-btn"
                      disabled={streaming || !rawCatchUp.trim()}
                      onClick={() => void handleRunExtract()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-action-primary px-3.5 py-2 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {streaming ? 'Extracting...' : 'Extract log & reminder'}
                    </button>
                    {streaming && (
                      <button
                        type="button"
                        onClick={stopGeneration}
                        className="inline-flex items-center gap-1 rounded-lg border border-hairline px-3 py-2 text-xs text-body hover:bg-hover cursor-pointer"
                      >
                        <Square className="h-3 w-3" />
                        Stop
                      </button>
                    )}
                  </div>

                  {extracted && (
                    <div className="space-y-3">
                      {/* Extracted activity card */}
                      <div className="rounded-xl border border-hairline bg-sunken/40 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                              Extracted {extracted.activity.type} ·{' '}
                              {formatDisplayDate(extracted.activity.date, true)}
                            </div>
                            <div className="mt-0.5 text-[13.5px] font-semibold text-ink">
                              {extracted.activity.summary}
                            </div>
                          </div>
                          <button
                            type="button"
                            data-testid="coach-log-activity-btn"
                            disabled={loggedExtractedAct}
                            onClick={() => {
                              onLogActivity({
                                contactId: contact.id,
                                ...extracted.activity,
                              });
                              setLoggedExtractedAct(true);
                            }}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer ${
                              loggedExtractedAct
                                ? 'bg-success-tint text-success'
                                : 'bg-action-primary text-action-primary-text hover:bg-action-primary-hover'
                            }`}
                          >
                            {loggedExtractedAct ? (
                              <>
                                <Check className="h-3 w-3" />
                                Logged
                              </>
                            ) : (
                              'Log Activity'
                            )}
                          </button>
                        </div>
                        {extracted.activity.details && (
                          <p className="mt-1.5 text-xs text-body">
                            {extracted.activity.details}
                          </p>
                        )}
                      </div>

                      {/* Extracted reminder card */}
                      {extracted.reminder && (
                        <div className="rounded-xl border border-hairline bg-sunken/40 p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-semibold tracking-wider text-warning uppercase">
                                Suggested reminder ·{' '}
                                {formatDisplayDate(extracted.reminder.nextDate, true)} (
                                {extracted.reminder.frequency})
                              </div>
                              <div className="mt-0.5 text-[13.5px] font-semibold text-ink">
                                {extracted.reminder.title}
                              </div>
                            </div>
                            <button
                              type="button"
                              data-testid="coach-save-reminder-btn"
                              disabled={savedExtractedRem}
                              onClick={() => {
                                onSaveReminder({
                                  contactId: contact.id,
                                  ...extracted.reminder!,
                                });
                                setSavedExtractedRem(true);
                              }}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer ${
                                savedExtractedRem
                                  ? 'bg-success-tint text-success'
                                  : 'bg-action-primary text-action-primary-text hover:bg-action-primary-hover'
                              }`}
                            >
                              {savedExtractedRem ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Saved
                                </>
                              ) : (
                                <>
                                  <Bell className="h-3 w-3" />
                                  Save Reminder
                                </>
                              )}
                            </button>
                          </div>
                          {extracted.reminder.description && (
                            <p className="mt-1 text-xs text-body">
                              {extracted.reminder.description}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Optional extracted gift hint */}
                      {extracted.giftHint && (
                        <div className="rounded-xl border border-hairline bg-sunken/40 p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-semibold tracking-wider text-success uppercase">
                                Gift hint noticed
                              </div>
                              <div className="mt-0.5 text-[13.5px] font-semibold text-ink">
                                {extracted.giftHint.title}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={savedExtractedGift}
                              onClick={() => {
                                onSaveGiftIdea({
                                  contactId: contact.id,
                                  ...extracted.giftHint!,
                                });
                                setSavedExtractedGift(true);
                              }}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer ${
                                savedExtractedGift
                                  ? 'bg-success-tint text-success'
                                  : 'bg-action-primary text-action-primary-text hover:bg-action-primary-hover'
                              }`}
                            >
                              {savedExtractedGift ? 'Saved ✓' : 'Save to Gift List'}
                            </button>
                          </div>
                          {extracted.giftHint.notes && (
                            <p className="mt-1 text-xs text-body">{extracted.giftHint.notes}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Live streaming text preview */}
              {streaming && streamPreview && (
                <div className="rounded-xl border border-hairline bg-sunken/50 p-3 font-mono text-[11.5px] whitespace-pre-wrap text-body max-h-48 overflow-y-auto">
                  {streamPreview}
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-danger/30 bg-danger-tint px-3 py-2 text-xs text-danger"
                >
                  {errorMessage}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
