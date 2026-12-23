import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import { addDaysToIso, formatIsoDate, parseIsoDate } from '../crm/dates';
import {
  getContactFullName,
  type CallActivity,
  type CallActivityType,
  type Contact,
  type Gift,
  type InteractionInitiator,
  type Note,
  type ReminderFrequency,
  type UpcomingReminderItem,
} from '../crm/types';
import {
  getAccountEpoch,
  guardNimiRuntime,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  type NimiRequireRuntimeBlockedResult,
} from './runtime';

export const COMPANION_SLOT_ID = 'companion';

export interface ParsedGiftSuggestion {
  readonly title: string;
  readonly occasion: string;
  readonly estimatedPrice: string;
  readonly reason: string;
}

export interface ParsedMessageDraft {
  readonly subject: string;
  readonly body: string;
  readonly rawText: string;
}

export interface ExtractedActivityDraft {
  readonly type: CallActivityType;
  readonly date: string;
  readonly summary: string;
  readonly details: string;
  readonly emotion: string;
  readonly initiatedBy: InteractionInitiator;
}

export interface ExtractedReminderDraft {
  readonly title: string;
  readonly nextDate: string;
  readonly frequency: ReminderFrequency;
  readonly description: string;
}

export interface ExtractedGiftHintDraft {
  readonly title: string;
  readonly occasion: string;
  readonly estimatedPrice: string;
  readonly notes: string;
}

export interface ParsedCatchUpExtraction {
  readonly activity: ExtractedActivityDraft;
  readonly reminder: ExtractedReminderDraft | null;
  readonly giftHint: ExtractedGiftHintDraft | null;
  readonly rawText: string;
}

export type CoachStreamResult<T> =
  | { readonly status: 'completed'; readonly data: T }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

type RawStreamOutcome =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

async function runCompanionTextStream(input: {
  readonly feature: string;
  readonly messages: NimiLocalAppTextMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<RawStreamOutcome> {
  const startEpoch = getAccountEpoch();
  const guard = await guardNimiRuntime({
    feature: input.feature,
    action: 'ai',
    slotId: COMPANION_SLOT_ID,
  });
  if (getAccountEpoch() !== startEpoch) {
    return { status: 'cancelled', partialText: '' };
  }
  if (!guard.ok) {
    return { status: 'connection-required', blocked: guard };
  }

  const scope = guard.scope;
  if (scope.signal.aborted || input.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let streamCancel: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void streamCancel?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  const onAbort = () => triggerCancel();
  input.signal?.addEventListener('abort', onAbort, { once: true });
  scope.signal.addEventListener('abort', onAbort, { once: true });

  let accumulated = '';
  let sawTerminal = false;

  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: COMPANION_SLOT_ID },
      messages: input.messages,
      ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
      ...(input.maxTokens !== undefined ? { maxTokens: input.maxTokens } : {}),
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    streamCancel = () => stream.cancel();

    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || input.signal?.aborted || getAccountEpoch() !== startEpoch) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }

      if (event.type === 'delta') {
        accumulated += event.text;
        input.onDelta?.(event.text, accumulated);
      } else if (event.type === 'completed') {
        sawTerminal = true;
        return { status: 'completed', text: accumulated };
      } else if (event.type === 'failed') {
        sawTerminal = true;
        const message = event.actionHint
          ? `${event.reasonCode}: ${event.actionHint}`
          : `AI generation failed (${event.reasonCode})`;
        return { status: 'failed', message, partialText: accumulated };
      }
    }

    if (!sawTerminal) {
      if (cancelled) {
        return { status: 'cancelled', partialText: accumulated };
      }
      if (accumulated.trim().length > 0) {
        return { status: 'completed', text: accumulated };
      }
      return {
        status: 'failed',
        message: 'Stream ended before returning text.',
        partialText: accumulated,
      };
    }

    return { status: 'completed', text: accumulated };
  } catch (error) {
    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    if (isNimiConnectionRequiredResult(error)) {
      return { status: 'connection-required', blocked: error };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    input.signal?.removeEventListener('abort', onAbort);
    scope.signal.removeEventListener('abort', onAbort);
  }
}

function summarizeContactContext(input: {
  readonly contact: Contact;
  readonly existingGifts?: readonly Gift[];
  readonly recentActivities?: readonly CallActivity[];
  readonly notes?: readonly Note[];
  readonly upcomingReminders?: readonly UpcomingReminderItem[];
}): string {
  // Privacy minimization: NEVER include contact email addresses, phone numbers,
  // or street addresses in prompts sent to the AI runtime.
  const { contact } = input;
  const lines = [
    `Name: ${getContactFullName(contact)}${contact.nickname ? ` (nickname: ${contact.nickname})` : ''}`,
    `Relationship: ${contact.relationshipToMe || contact.category}`,
    contact.pronouns ? `Pronouns: ${contact.pronouns}` : '',
    contact.jobTitle || contact.company
      ? `Work: ${[contact.jobTitle, contact.company].filter(Boolean).join(' at ')}`
      : '',
    contact.bio ? `About: ${contact.bio}` : '',
    contact.howWeMet ? `How we met: ${contact.howWeMet}` : '',
    contact.foodPreferences.length > 0
      ? `Food & drink loves: ${contact.foodPreferences.join(', ')}`
      : '',
    contact.coffeeOrTea ? `Coffee/tea order: ${contact.coffeeOrTea}` : '',
    contact.allergies.length > 0 ? `Allergies/dietary limits: ${contact.allergies.join(', ')}` : '',
    contact.pets.length > 0
      ? `Pets: ${contact.pets.map((p) => `${p.name} (${p.species}${p.notes ? ` — ${p.notes}` : ''})`).join('; ')}`
      : '',
    contact.tags.length > 0 ? `Tags: ${contact.tags.join(', ')}` : '',
  ];

  if (input.notes && input.notes.length > 0) {
    lines.push(
      `Personal notes:\n${input.notes
        .slice(0, 5)
        .map((n) => `- ${n.body}`)
        .join('\n')}`,
    );
  }
  if (input.recentActivities && input.recentActivities.length > 0) {
    lines.push(
      `Recent interactions:\n${input.recentActivities
        .slice(0, 4)
        .map((a) => `- [${a.date} ${a.type}] ${a.summary}${a.details ? `: ${a.details}` : ''}`)
        .join('\n')}`,
    );
  }
  if (input.existingGifts && input.existingGifts.length > 0) {
    lines.push(
      `Existing gift list (avoid duplicating):\n${input.existingGifts
        .slice(0, 8)
        .map((g) => `- ${g.title} (${g.status}${g.occasion ? `, ${g.occasion}` : ''})`)
        .join('\n')}`,
    );
  }
  if (input.upcomingReminders && input.upcomingReminders.length > 0) {
    lines.push(
      `Upcoming dates:\n${input.upcomingReminders
        .slice(0, 4)
        .map((r) => `- ${r.title} (${r.dueDate}, in ${r.daysUntil} days)`)
        .join('\n')}`,
    );
  }

  return lines.filter(Boolean).join('\n');
}

function extractJsonBlock(rawText: string): unknown | null {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    // Try extracting outermost JSON object or array
    const firstBrace = candidate.indexOf('{');
    const firstBracket = candidate.indexOf('[');
    const start =
      firstBrace === -1
        ? firstBracket
        : firstBracket === -1
          ? firstBrace
          : Math.min(firstBrace, firstBracket);
    if (start === -1) return null;
    const isArray = candidate[start] === '[';
    const end = candidate.lastIndexOf(isArray ? ']' : '}');
    if (end <= start) return null;
    try {
      return JSON.parse(candidate.slice(start, end + 1)) as unknown;
    } catch {
      return null;
    }
  }
}

export function buildGiftBrainstormMessages(input: {
  readonly contact: Contact;
  readonly existingGifts: readonly Gift[];
  readonly recentActivities: readonly CallActivity[];
  readonly notes: readonly Note[];
  readonly occasion: string;
  readonly budget: string;
}): NimiLocalAppTextMessage[] {
  const systemPrompt = [
    'You are Monica AI Relationship & Gift Coach — warm, grounded, and genuinely thoughtful.',
    'Suggest 4 distinct, specific, personal gift ideas based strictly on the person’s preferences, pets, hobbies, allergies, and notes. Never repeat items already on their gift list, and strictly respect any allergies/dietary limits.',
    'Respond ONLY with valid JSON matching this schema:',
    '{"gifts":[{"title":"short gift name","occasion":"occasion","estimatedPrice":"$35-$50","reason":"1-2 warm sentences tying back to their real details"}]}',
  ].join('\n');

  const userLines = [
    summarizeContactContext({
      contact: input.contact,
      existingGifts: input.existingGifts,
      recentActivities: input.recentActivities,
      notes: input.notes,
    }),
    `Occasion: ${input.occasion.trim() || 'Thoughtful surprise / Birthday'}`,
    `Target budget: ${input.budget.trim() || 'Flexible ($25–$80)'}`,
  ];

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: userLines.join('\n\n') },
  ];
}

export function parseGiftIdeasOutput(
  rawText: string,
  fallbackOccasion = 'Birthday',
): ParsedGiftSuggestion[] {
  const parsed = extractJsonBlock(rawText);
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).gifts)
      ? ((parsed as Record<string, unknown>).gifts as unknown[])
      : null;

  if (rawList) {
    const normalized: ParsedGiftSuggestion[] = [];
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const title = typeof obj.title === 'string' ? obj.title.trim() : '';
      if (!title) continue;
      normalized.push({
        title,
        occasion:
          typeof obj.occasion === 'string' && obj.occasion.trim()
            ? obj.occasion.trim()
            : fallbackOccasion,
        estimatedPrice:
          typeof obj.estimatedPrice === 'string'
            ? obj.estimatedPrice.trim()
            : typeof obj.price === 'string'
              ? obj.price.trim()
              : '',
        reason:
          typeof obj.reason === 'string'
            ? obj.reason.trim()
            : typeof obj.notes === 'string'
              ? obj.notes.trim()
              : '',
      });
    }
    if (normalized.length > 0) return normalized.slice(0, 6);
  }

  // Fallback parser for bulleted / numbered lists (e.g., "1. **Ceramic mug** ($35) — Because...")
  const suggestions: ParsedGiftSuggestion[] = [];
  for (const rawLine of rawText.split(/\r?\n/)) {
    const line = rawLine.trim();
    const bullet = /^(?:\d+[.)]|[-*•])\s+(.+)$/.exec(line);
    if (!bullet) continue;
    const content = bullet[1].trim();
    const priceMatch = /(\$\d+(?:\s*[-–]\s*\$?\d+)?)/.exec(content);
    const splitParts = content.split(/\s+[—–-]\s+|:\s+/);
    const title = splitParts[0]
      .replace(/\(\$\d+[^)]*\)/g, '')
      .trim()
      .replace(/^\*\*|\*\*$/g, '')
      .trim();
    const reason = splitParts.slice(1).join(' — ').trim();
    if (title.length >= 3) {
      suggestions.push({
        title,
        occasion: fallbackOccasion,
        estimatedPrice: priceMatch ? priceMatch[1] : '',
        reason,
      });
    }
  }

  return suggestions.slice(0, 6);
}

export async function streamGiftIdeas(input: {
  readonly contact: Contact;
  readonly existingGifts: readonly Gift[];
  readonly recentActivities: readonly CallActivity[];
  readonly notes: readonly Note[];
  readonly occasion: string;
  readonly budget: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<CoachStreamResult<ParsedGiftSuggestion[]>> {
  const messages = buildGiftBrainstormMessages(input);
  const result = await runCompanionTextStream({
    feature: 'Brainstorm Gift Ideas',
    messages,
    temperature: 0.7,
    maxTokens: 900,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;
  const gifts = parseGiftIdeasOutput(result.text, input.occasion || 'Birthday');
  if (gifts.length === 0) {
    return {
      status: 'failed',
      message: 'Could not parse gift ideas from the model response.',
      partialText: result.text,
    };
  }
  return { status: 'completed', data: gifts };
}

export type MessageDraftTone = 'warm-casual' | 'heartfelt' | 'short-text' | 'thoughtful-note';

export function buildMessageDraftMessages(input: {
  readonly contact: Contact;
  readonly recentActivities: readonly CallActivity[];
  readonly upcomingReminders: readonly UpcomingReminderItem[];
  readonly occasion: string;
  readonly tone: MessageDraftTone;
  readonly extraContext: string;
}): NimiLocalAppTextMessage[] {
  const toneGuide: Record<MessageDraftTone, string> = {
    'warm-casual': 'Warm, natural, relaxed — like a genuine friend texting or writing.',
    heartfelt: 'Deeply appreciative, warm, sincere, without sounding stiff or cliché.',
    'short-text': 'Crisp 2–3 sentences ready to paste into a quick text message.',
    'thoughtful-note': 'Handwritten-card warmth, reflective, referencing shared memories.',
  };

  const systemPrompt = [
    'You are Monica AI Relationship Coach helping draft a genuine, personal message to someone the user cares about.',
    'Keep the voice human, specific to their real details, never robotic or overly formal.',
    `Requested tone: ${toneGuide[input.tone]}`,
    'Respond using these exact labeled sections:',
    'Subject: <optional short subject line or "Text message">',
    '---',
    '<the ready-to-send message body>',
  ].join('\n');

  const userLines = [
    summarizeContactContext({
      contact: input.contact,
      recentActivities: input.recentActivities,
      upcomingReminders: input.upcomingReminders,
    }),
    `Occasion / goal: ${input.occasion.trim() || 'Warm catch-up'}`,
    input.extraContext.trim() ? `Extra detail to weave in: ${input.extraContext.trim()}` : '',
  ].filter(Boolean);

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: userLines.join('\n\n') },
  ];
}

export function parseMessageDraftOutput(rawText: string): ParsedMessageDraft {
  const trimmed = rawText.trim();
  const subjectMatch = /^(?:\*\*)?Subject(?:\*\*)?\s*:\s*(.+)$/im.exec(trimmed);
  const subject = subjectMatch ? subjectMatch[1].replace(/^\*\*|\*\*$/g, '').trim() : '';

  let body = trimmed;
  const sepIdx = trimmed.indexOf('---');
  if (sepIdx !== -1) {
    body = trimmed.slice(sepIdx + 3).trim();
  } else {
    body = trimmed
      .split(/\r?\n/)
      .filter((line) => !/^(?:\*\*)?Subject(?:\*\*)?\s*:/i.test(line.trim()))
      .join('\n')
      .trim();
  }

  return {
    subject,
    body: body || trimmed,
    rawText: trimmed,
  };
}

export async function streamMessageDraft(input: {
  readonly contact: Contact;
  readonly recentActivities: readonly CallActivity[];
  readonly upcomingReminders: readonly UpcomingReminderItem[];
  readonly occasion: string;
  readonly tone: MessageDraftTone;
  readonly extraContext: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<CoachStreamResult<ParsedMessageDraft>> {
  const messages = buildMessageDraftMessages(input);
  const result = await runCompanionTextStream({
    feature: 'Draft Personal Message',
    messages,
    temperature: 0.7,
    maxTokens: 650,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;
  return { status: 'completed', data: parseMessageDraftOutput(result.text) };
}

const VALID_ACTIVITY_TYPES: readonly CallActivityType[] = [
  'call',
  'coffee',
  'dinner',
  'walk',
  'message',
  'visit',
  'event',
];
const VALID_INITIATORS: readonly InteractionInitiator[] = ['me', 'them', 'mutual'];
const VALID_FREQUENCIES: readonly ReminderFrequency[] = ['once', 'weekly', 'monthly', 'yearly'];

function normalizeActivityType(value: unknown): CallActivityType {
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim() as CallActivityType;
    if (VALID_ACTIVITY_TYPES.includes(lower)) return lower;
    if (lower.includes('phone') || lower.includes('video')) return 'call';
    if (lower.includes('lunch') || lower.includes('meal') || lower.includes('brunch')) return 'dinner';
    if (lower.includes('tea') || lower.includes('cafe')) return 'coffee';
    if (lower.includes('hike') || lower.includes('run')) return 'walk';
    if (lower.includes('text') || lower.includes('email')) return 'message';
  }
  return 'call';
}

function normalizeInitiator(value: unknown): InteractionInitiator {
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim() as InteractionInitiator;
    if (VALID_INITIATORS.includes(lower)) return lower;
  }
  return 'mutual';
}

function normalizeFrequency(value: unknown): ReminderFrequency {
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim() as ReminderFrequency;
    if (VALID_FREQUENCIES.includes(lower)) return lower;
  }
  return 'once';
}

function normalizeIsoOrFallback(value: unknown, fallbackIso: string): string {
  if (typeof value === 'string' && parseIsoDate(value.trim())) {
    return value.trim();
  }
  return fallbackIso;
}

export function buildCatchUpExtractMessages(input: {
  readonly contact: Contact;
  readonly rawNote: string;
  readonly referenceDate?: Date;
}): NimiLocalAppTextMessage[] {
  const todayIso = formatIsoDate(input.referenceDate ?? new Date());
  const systemPrompt = [
    'You extract structured Monica Personal CRM entries from a user’s quick voice transcript or catch-up note.',
    `Today’s date is ${todayIso}. Resolve relative dates like "yesterday", "next Friday", or "in 2 weeks" into YYYY-MM-DD dates.`,
    'Respond ONLY with valid JSON matching this schema:',
    '{"activity":{"type":"call|coffee|dinner|walk|message|visit|event","date":"YYYY-MM-DD","summary":"short title","details":"clean factual notes","emotion":"Warm","initiatedBy":"me|them|mutual"},"reminder":{"title":"follow-up reminder","nextDate":"YYYY-MM-DD","frequency":"once|weekly|monthly|yearly","description":"optional detail"} | null,"giftHint":{"title":"gift idea mentioned","occasion":"Birthday|Anytime","estimatedPrice":"","notes":"why they would like it"} | null}',
  ].join('\n');

  const userText = [
    `Contact: ${getContactFullName(input.contact)} (${input.contact.relationshipToMe || input.contact.category})`,
    `Catch-up note:\n${input.rawNote.trim()}`,
  ].join('\n\n');

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: userText },
  ];
}

export function parseCatchUpExtractOutput(
  rawText: string,
  referenceIso: string = formatIsoDate(new Date()),
  fallbackRawNote = '',
): ParsedCatchUpExtraction {
  const parsed = extractJsonBlock(rawText);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const root = parsed as Record<string, unknown>;
    const rawAct = (root.activity && typeof root.activity === 'object'
      ? root.activity
      : root) as Record<string, unknown>;

    const summary =
      typeof rawAct.summary === 'string' && rawAct.summary.trim()
        ? rawAct.summary.trim()
        : (fallbackRawNote.trim().slice(0, 72) || 'Catch-up log');

    const activity: ExtractedActivityDraft = {
      type: normalizeActivityType(rawAct.type),
      date: normalizeIsoOrFallback(rawAct.date, referenceIso),
      summary,
      details:
        typeof rawAct.details === 'string' && rawAct.details.trim()
          ? rawAct.details.trim()
          : fallbackRawNote.trim(),
      emotion:
        typeof rawAct.emotion === 'string' && rawAct.emotion.trim()
          ? rawAct.emotion.trim()
          : 'Warm',
      initiatedBy: normalizeInitiator(rawAct.initiatedBy),
    };

    let reminder: ExtractedReminderDraft | null = null;
    if (root.reminder && typeof root.reminder === 'object' && !Array.isArray(root.reminder)) {
      const rem = root.reminder as Record<string, unknown>;
      const remTitle = typeof rem.title === 'string' ? rem.title.trim() : '';
      if (remTitle) {
        reminder = {
          title: remTitle,
          nextDate: normalizeIsoOrFallback(rem.nextDate ?? rem.date, addDaysToIso(referenceIso, 7)),
          frequency: normalizeFrequency(rem.frequency),
          description: typeof rem.description === 'string' ? rem.description.trim() : '',
        };
      }
    }

    let giftHint: ExtractedGiftHintDraft | null = null;
    if (root.giftHint && typeof root.giftHint === 'object' && !Array.isArray(root.giftHint)) {
      const gift = root.giftHint as Record<string, unknown>;
      const giftTitle = typeof gift.title === 'string' ? gift.title.trim() : '';
      if (giftTitle) {
        giftHint = {
          title: giftTitle,
          occasion: typeof gift.occasion === 'string' && gift.occasion.trim() ? gift.occasion.trim() : 'Anytime',
          estimatedPrice: typeof gift.estimatedPrice === 'string' ? gift.estimatedPrice.trim() : '',
          notes: typeof gift.notes === 'string' ? gift.notes.trim() : '',
        };
      }
    }

    return { activity, reminder, giftHint, rawText: rawText.trim() };
  }

  // Fallback when LLM outputs labeled text instead of JSON
  const extract = (re: RegExp): string => {
    const m = re.exec(rawText);
    return m ? m[1].replace(/^\*\*|\*\*$/g, '').trim() : '';
  };

  const summary =
    extract(/^(?:\*\*)?Summary(?:\*\*)?\s*:\s*(.+)$/im) ||
    fallbackRawNote.trim().split(/[.!?\n]/)[0]?.trim().slice(0, 72) ||
    'Catch-up log';
  const details =
    extract(/^(?:\*\*)?Details(?:\*\*)?\s*:\s*(.+)$/im) ||
    fallbackRawNote.trim() ||
    rawText.trim();
  const reminderTitle = extract(/^(?:\*\*)?Reminder(?:\*\*)?\s*:\s*(.+)$/im);
  const reminderDate = extract(/^(?:\*\*)?Reminder Date(?:\*\*)?\s*:\s*(.+)$/im);

  return {
    activity: {
      type: normalizeActivityType(extract(/^(?:\*\*)?Type(?:\*\*)?\s*:\s*(.+)$/im)),
      date: normalizeIsoOrFallback(extract(/^(?:\*\*)?Date(?:\*\*)?\s*:\s*(.+)$/im), referenceIso),
      summary,
      details,
      emotion: extract(/^(?:\*\*)?Emotion(?:\*\*)?\s*:\s*(.+)$/im) || 'Warm',
      initiatedBy: normalizeInitiator(extract(/^(?:\*\*)?Initiated(?:\*\*)?\s*:\s*(.+)$/im)),
    },
    reminder: reminderTitle
      ? {
          title: reminderTitle,
          nextDate: normalizeIsoOrFallback(reminderDate, addDaysToIso(referenceIso, 7)),
          frequency: 'once',
          description: '',
        }
      : null,
    giftHint: null,
    rawText: rawText.trim(),
  };
}

export async function streamCatchUpExtract(input: {
  readonly contact: Contact;
  readonly rawNote: string;
  readonly referenceDate?: Date;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<CoachStreamResult<ParsedCatchUpExtraction>> {
  const refDate = input.referenceDate ?? new Date();
  const messages = buildCatchUpExtractMessages({
    contact: input.contact,
    rawNote: input.rawNote,
    referenceDate: refDate,
  });
  const result = await runCompanionTextStream({
    feature: 'Extract Catch-Up Log & Reminder',
    messages,
    temperature: 0.2,
    maxTokens: 750,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;
  return {
    status: 'completed',
    data: parseCatchUpExtractOutput(result.text, formatIsoDate(refDate), input.rawNote),
  };
}
