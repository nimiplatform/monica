import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Contact } from '../../crm/types';
import {
  buildGiftBrainstormMessages,
  parseCatchUpExtractOutput,
  parseGiftIdeasOutput,
  parseMessageDraftOutput,
  streamCatchUpExtract,
  streamGiftIdeas,
} from '../coach';
import {
  advanceAccountEpoch,
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  setRequireRuntimeOverride,
} from '../runtime';

function makeTestContact(): Contact {
  return {
    id: '42',
    firstName: 'Ada',
    lastName: 'Lovelace',
    nickname: 'Ada',
    pronouns: 'she/her',
    relationshipToMe: 'Mentor',
    category: 'friend',
    tone: 'indigo',
    favourite: true,
    archived: false,
    birthday: '1815-12-10',
    email: 'ada.secret.email@example.invalid',
    phone: '+44-20-9999-8888',
    location: '12 St James Square, London',
    jobTitle: 'Mathematician',
    company: 'Analytical Engine Lab',
    howWeMet: 'Royal Society lecture',
    bio: 'Loves poetry and mechanical computation',
    foodPreferences: ['Earl Grey tea'],
    allergies: ['Peanuts'],
    coffeeOrTea: 'Earl Grey',
    pets: [{ id: 'pet-1', name: 'Puff', species: 'Spaniel', notes: '' }],
    tags: ['Math', 'Tea'],
    lastViewedAt: '2026-12-01T00:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

describe('Monica AI Relationship & Gift Coach parsers, PII minimization & streaming runner', () => {
  afterEach(() => {
    setRequireRuntimeOverride(null);
  });

  it('grounds gift brainstorm prompt in preferences/allergies while EXCLUDING email, phone, and address PII', () => {
    const contact = makeTestContact();
    const messages = buildGiftBrainstormMessages({
      contact,
      existingGifts: [
        {
          id: 'g-1',
          contactId: '42',
          title: 'Hand-thrown stoneware matcha bowl',
          status: 'idea',
          occasion: 'Birthday',
          estimatedPrice: '$45',
          url: '',
          notes: '',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      recentActivities: [],
      notes: [],
      occasion: 'Birthday',
      budget: '$40-$70',
    });

    expect(messages).toHaveLength(2);
    expect(messages[1].text).toContain('Peanuts');
    expect(messages[1].text).toContain('Puff');
    expect(messages[1].text).toContain('Hand-thrown stoneware matcha bowl');

    // Privacy minimization: NEVER send email, phone, or street address to AI!
    const fullPrompt = `${messages[0].text}\n${messages[1].text}`;
    expect(fullPrompt).not.toContain('ada.secret.email@example.invalid');
    expect(fullPrompt).not.toContain('+44-20-9999-8888');
    expect(fullPrompt).not.toContain('12 St James Square');
  });

  it('parses gift ideas from clean JSON, fenced JSON, and bulleted markdown fallback', () => {
    const jsonRaw = JSON.stringify({
      gifts: [
        {
          title: 'Bamboo matcha whisk set',
          occasion: 'Birthday',
          estimatedPrice: '$32',
          reason: 'Pairs nicely with her daily tea ritual.',
        },
      ],
    });
    expect(parseGiftIdeasOutput(jsonRaw)).toHaveLength(1);
    expect(parseGiftIdeasOutput(`\`\`\`json\n${jsonRaw}\n\`\`\``)).toHaveLength(1);

    const bulletRaw = '1. **Oolong tasting flight** ($38) — Great match for her weekend tea ritual';
    const parsedBullets = parseGiftIdeasOutput(bulletRaw, 'Birthday');
    expect(parsedBullets[0]?.title).toBe('Oolong tasting flight');
    expect(parsedBullets[0]?.estimatedPrice).toBe('$38');
  });

  it('parses drafted personal messages and structured catch-up extraction cleanly', () => {
    const parsedMsg = parseMessageDraftOutput('Subject: Happy birthday!\n---\nWarmest wishes today.');
    expect(parsedMsg.subject).toBe('Happy birthday!');
    expect(parsedMsg.body).toBe('Warmest wishes today.');

    const extracted = parseCatchUpExtractOutput(
      JSON.stringify({
        activity: {
          type: 'coffee',
          date: '2026-12-20',
          summary: 'Tea catch-up',
          details: 'Great conversation',
          emotion: 'Warm',
          initiatedBy: 'mutual',
        },
        reminder: {
          title: 'Send research link',
          nextDate: '2026-12-28',
          frequency: 'once',
          description: '',
        },
        giftHint: {
          title: 'Fountain pen ink set',
          occasion: 'Birthday',
          estimatedPrice: '$35',
          notes: 'Likes teal ink',
        },
      }),
      '2026-12-23',
    );
    expect(extracted.activity.type).toBe('coffee');
    expect(extracted.reminder?.title).toBe('Send research link');
    expect(extracted.giftHint?.title).toBe('Fountain pen ink set');
  });

  it('handles connection-required, streams companion turns, and aborts cleanly when accountEpoch advances', async () => {
    const contact = makeTestContact();

    setRequireRuntimeOverride(async () => ({
      ok: false,
      reason: 'disconnected',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    }));

    const blocked = await streamGiftIdeas({
      contact,
      existingGifts: [],
      recentActivities: [],
      notes: [],
      occasion: 'Birthday',
      budget: '$50',
    });
    expect(blocked.status).toBe('connection-required');

    // Simulate accountEpoch advancing mid-stream (revocation/account-switch)
    const cancelSpy = vi.fn(async () => undefined);
    const controller = new AbortController();
    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: controller.signal,
        client: {
          ai: {
            text: {
              streamTurn: vi.fn(async () => ({
                cancel: cancelSpy,
                async *[Symbol.asyncIterator]() {
                  yield { type: 'delta', text: '{"activity":' };
                  advanceAccountEpoch();
                  yield { type: 'delta', text: '{"summary":"stale"}}' };
                  yield { type: 'completed' };
                },
              })),
            },
          },
        },
      } as never,
    }));

    const cancelledResult = await streamCatchUpExtract({
      contact,
      rawNote: 'Quick chat',
      referenceDate: new Date('2026-12-23T00:00:00Z'),
    });
    expect(cancelledResult.status).toBe('cancelled');
    expect(cancelSpy).toHaveBeenCalled();
  });
});
