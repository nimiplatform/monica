import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStarterState } from '../../crm/starterData';
import {
  buildGiftBrainstormMessages,
  parseCatchUpExtractOutput,
  parseGiftIdeasOutput,
  parseMessageDraftOutput,
  streamCatchUpExtract,
  streamGiftIdeas,
} from '../coach';
import {
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  setRequireRuntimeOverride,
} from '../runtime';

describe('Monica AI Relationship & Gift Coach parsers and streaming runner', () => {
  afterEach(() => {
    setRequireRuntimeOverride(null);
  });

  it('grounds gift brainstorm prompt in allergies, preferences, pets, and existing gifts', () => {
    const state = createStarterState(new Date(2026, 5, 10));
    const clara = state.contacts.find((c) => c.id === 'contact-clara')!;
    const messages = buildGiftBrainstormMessages({
      contact: clara,
      existingGifts: state.gifts.filter((g) => g.contactId === clara.id),
      recentActivities: state.activities.filter((a) => a.contactId === clara.id),
      notes: state.notes.filter((n) => n.contactId === clara.id),
      occasion: 'Birthday',
      budget: '$40-$70',
    });

    expect(messages).toHaveLength(2);
    expect(messages[1].text).toContain('Peanuts');
    expect(messages[1].text).toContain('Mochi');
    expect(messages[1].text).toContain('Hand-thrown stoneware matcha bowl');
  });

  it('parses gift ideas from clean JSON, fenced JSON, and bulleted markdown fallback', () => {
    const jsonRaw = JSON.stringify({
      gifts: [
        {
          title: 'Bamboo matcha whisk set',
          occasion: 'Birthday',
          estimatedPrice: '$32',
          reason: 'Pairs nicely with her daily oat matcha ritual.',
        },
        {
          title: 'Shiba Inu ceramic chopstick rests',
          occasion: 'Birthday',
          estimatedPrice: '$24',
          reason: 'A playful nod to Mochi.',
        },
      ],
    });
    const parsedJson = parseGiftIdeasOutput(jsonRaw);
    expect(parsedJson).toHaveLength(2);
    expect(parsedJson[0].title).toBe('Bamboo matcha whisk set');
    expect(parsedJson[0].estimatedPrice).toBe('$32');

    const fencedRaw = `Here are ideas:\n\`\`\`json\n${jsonRaw}\n\`\`\``;
    expect(parseGiftIdeasOutput(fencedRaw)).toHaveLength(2);

    const bulletRaw = [
      '1. **Oolong tasting flight** ($38) — Great match for her weekend tea ritual',
      '2. **Botanical watercolor postcard pad** ($22) — Easy to mail prints to friends',
    ].join('\n');
    const parsedBullets = parseGiftIdeasOutput(bulletRaw, 'Birthday');
    expect(parsedBullets).toHaveLength(2);
    expect(parsedBullets[0].title).toBe('Oolong tasting flight');
    expect(parsedBullets[0].estimatedPrice).toBe('$38');
    expect(parsedBullets[0].reason).toContain('tea ritual');
  });

  it('parses drafted personal messages cleanly', () => {
    const raw = [
      'Subject: Happy birthday, Clar!',
      '---',
      'Happy birthday Clara! Hope your morning starts with a great iced matcha and plenty of Mochi cuddles.',
    ].join('\n');
    const parsed = parseMessageDraftOutput(raw);
    expect(parsed.subject).toBe('Happy birthday, Clar!');
    expect(parsed.body).toContain('iced matcha');
  });

  it('parses structured catch-up log, reminder, and gift hint from JSON and labeled fallback', () => {
    const jsonRaw = `\`\`\`json
    {
      "activity": {
        "type": "coffee",
        "date": "2026-06-10",
        "summary": "Pour-over catch-up before his tempo run",
        "details": "Marcus is feeling good about the Portland half marathon and wants to try the new ramen shop.",
        "emotion": "Energized",
        "initiatedBy": "mutual"
      },
      "reminder": {
        "title": "Wish Marcus luck before race morning",
        "nextDate": "2026-06-24",
        "frequency": "once",
        "description": "Text him the evening before"
      },
      "giftHint": {
        "title": "Running hydration belt",
        "occasion": "Birthday",
        "estimatedPrice": "$40",
        "notes": "Mentioned his old flask bounces"
      }
    }
    \`\`\``;

    const extracted = parseCatchUpExtractOutput(jsonRaw, '2026-06-10');
    expect(extracted.activity.type).toBe('coffee');
    expect(extracted.activity.date).toBe('2026-06-10');
    expect(extracted.reminder?.title).toBe('Wish Marcus luck before race morning');
    expect(extracted.reminder?.nextDate).toBe('2026-06-24');
    expect(extracted.giftHint?.title).toBe('Running hydration belt');

    const textFallback = [
      'Type: dinner',
      'Date: 2026-06-09',
      'Summary: Thai dinner with Priya',
      'Details: Swapped Kyoto travel notes.',
      'Reminder: Send Kyoto izakaya pin',
      'Reminder Date: 2026-06-16',
    ].join('\n');
    const fallbackParsed = parseCatchUpExtractOutput(textFallback, '2026-06-10');
    expect(fallbackParsed.activity.type).toBe('dinner');
    expect(fallbackParsed.activity.summary).toBe('Thai dinner with Priya');
    expect(fallbackParsed.reminder?.title).toBe('Send Kyoto izakaya pin');
    expect(fallbackParsed.reminder?.nextDate).toBe('2026-06-16');
  });

  it('handles connection-required gracefully and streams companion slot turns cleanly', async () => {
    const state = createStarterState(new Date(2026, 5, 10));
    const clara = state.contacts.find((c) => c.id === 'contact-clara')!;

    setRequireRuntimeOverride(async () => ({
      ok: false,
      reason: 'disconnected',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    }));

    const blocked = await streamGiftIdeas({
      contact: clara,
      existingGifts: [],
      recentActivities: [],
      notes: [],
      occasion: 'Birthday',
      budget: '$50',
    });
    expect(blocked.status).toBe('connection-required');

    // Now test live streaming with mocked companion slot
    const controller = new AbortController();
    const streamTurn = vi.fn(async () => ({
      cancel: vi.fn(async () => undefined),
      async *[Symbol.asyncIterator]() {
        yield {
          type: 'delta',
          text: '{"activity":{"type":"call","date":"2026-06-10","summary":"Quick check-in","details":"All great","emotion":"Warm","initiatedBy":"me"},',
        };
        yield {
          type: 'delta',
          text: '"reminder":{"title":"Follow up on art show","nextDate":"2026-06-18","frequency":"once","description":""},"giftHint":null}',
        };
        yield { type: 'completed' };
      },
    }));

    setRequireRuntimeOverride(async (opts) => {
      expect(opts?.slotId).toBe('companion');
      return {
        ok: true,
        scope: {
          signal: controller.signal,
          client: {
            ai: { text: { streamTurn } },
          },
        } as never,
      };
    });

    const deltas: string[] = [];
    const result = await streamCatchUpExtract({
      contact: clara,
      rawNote: 'Called Clara today, remind me next week to ask about the art show',
      referenceDate: new Date(2026, 5, 10),
      onDelta: (d) => deltas.push(d),
    });

    expect(streamTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: { slotId: 'companion' },
      }),
    );
    expect(deltas.length).toBe(2);
    expect(result.status).toBe('completed');
    if (result.status === 'completed') {
      expect(result.data.activity.summary).toBe('Quick check-in');
      expect(result.data.reminder?.title).toBe('Follow up on art show');
    }
  });
});
