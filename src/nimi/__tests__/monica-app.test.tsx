import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  getActiveNimiOperationCount,
  registerActiveNimiOperation,
  setRequireRuntimeOverride,
  startPassiveNimiLifecycleObserver,
} from '../runtime';

describe('Monica Nimi App UI & non-intrusive lifecycle guarantees', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    setRequireRuntimeOverride(null);
  });

  it('opens offline with zero permanent Nimi model pills or login walls, and renders <nimi-model-pill> ONLY inside the AI Coach drawer', async () => {
    const { container } = render(<App />);

    // Dashboard renders immediately with starter data
    expect(screen.getByTestId('monica-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-upcoming-reminders')).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-favourites')).toBeInTheDocument();

    // ZERO model pills rendered on the default workspace chrome
    expect(container.querySelectorAll('nimi-model-pill')).toHaveLength(0);

    // Navigate to Contacts & switch to Relationship Graph
    fireEvent.click(screen.getByTestId('nav-contacts'));
    expect(screen.getByTestId('monica-contacts')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('contacts-view-graph'));
    expect(screen.getByTestId('relationship-graph')).toBeInTheDocument();

    // Open Clara Vance's contact profile from Graph
    fireEvent.click(screen.getByTestId('graph-node-contact-clara'));
    fireEvent.click(screen.getByTestId('graph-open-profile-btn'));
    expect(screen.getByTestId('monica-contact-detail')).toBeInTheDocument();
    expect(container.querySelectorAll('nimi-model-pill')).toHaveLength(0);

    // Open Gifts tab and add a gift idea
    fireEvent.click(screen.getByTestId('contact-tab-gifts'));
    fireEvent.change(screen.getByTestId('gift-title-input'), {
      target: { value: 'Ceramic pour-over dripper' },
    });
    fireEvent.click(screen.getByTestId('gift-submit-btn'));
    expect(screen.getByText('Ceramic pour-over dripper')).toBeInTheDocument();

    // Open on-demand AI Coach drawer -> <nimi-model-pill slot-id="companion" /> appears ONLY inside it
    fireEvent.click(screen.getByTestId('open-ai-coach-btn'));
    const drawer = screen.getByTestId('ai-coach-drawer');
    expect(drawer).toBeInTheDocument();
    const pills = drawer.querySelectorAll('nimi-model-pill');
    expect(pills).toHaveLength(1);
    expect(pills[0]?.getAttribute('slot-id')).toBe('companion');

    // Mock AI Gift Brainstorm -> 1-click Save to Gift List
    const scopeCtrl = new AbortController();
    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: scopeCtrl.signal,
        client: {
          ai: {
            text: {
              streamTurn: vi.fn(async () => ({
                cancel: vi.fn(async () => undefined),
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: 'delta',
                    text: JSON.stringify({
                      gifts: [
                        {
                          title: 'Handcrafted Hinoki Tea Tray',
                          occasion: 'Birthday',
                          estimatedPrice: '$52',
                          reason: 'Complements her oat matcha ritual.',
                        },
                      ],
                    }),
                  };
                  yield { type: 'completed' };
                },
              })),
            },
          },
        },
      } as never,
    }));

    fireEvent.click(screen.getByTestId('coach-run-gifts-btn'));
    await waitFor(() => {
      expect(screen.getByText('Handcrafted Hinoki Tea Tray')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('coach-save-gift-btn'));
    fireEvent.click(screen.getByTestId('ai-coach-close-btn'));

    // Saved gift appears immediately in Clara's Gifts tab, and model pill is gone again
    expect(screen.getByText('Handcrafted Hinoki Tea Tray')).toBeInTheDocument();
    expect(container.querySelectorAll('nimi-model-pill')).toHaveLength(0);

    // Open AI Coach Catch-Up tab -> extract structured log & reminder -> 1-click Log Activity & Save Reminder
    setRequireRuntimeOverride(async () => ({
      ok: true,
      scope: {
        signal: scopeCtrl.signal,
        client: {
          ai: {
            text: {
              streamTurn: vi.fn(async () => ({
                cancel: vi.fn(async () => undefined),
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: 'delta',
                    text: JSON.stringify({
                      activity: {
                        type: 'coffee',
                        date: '2026-06-10',
                        summary: 'Matcha catch-up after ceramics class',
                        details: 'Clara finished glazing two stoneware bowls.',
                        emotion: 'Warm',
                        initiatedBy: 'mutual',
                      },
                      reminder: {
                        title: 'Visit Clara art walk booth',
                        nextDate: '2026-06-20',
                        frequency: 'once',
                        description: 'Bring flowers',
                      },
                      giftHint: null,
                    }),
                  };
                  yield { type: 'completed' };
                },
              })),
            },
          },
        },
      } as never,
    }));

    fireEvent.click(screen.getByTestId('open-ai-coach-btn'));
    fireEvent.click(screen.getByTestId('coach-tab-extract'));
    fireEvent.change(screen.getByTestId('coach-extract-input'), {
      target: { value: 'Had matcha with Clara after ceramics class, remind me about the art walk' },
    });
    fireEvent.click(screen.getByTestId('coach-run-extract-btn'));

    await waitFor(() => {
      expect(screen.getByText('Matcha catch-up after ceramics class')).toBeInTheDocument();
      expect(screen.getByText('Visit Clara art walk booth')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('coach-log-activity-btn'));
    fireEvent.click(screen.getByTestId('coach-save-reminder-btn'));
    fireEvent.click(screen.getByTestId('ai-coach-close-btn'));

    // Verify logged activity & saved reminder appear in Contact Detail tabs
    fireEvent.click(screen.getByTestId('contact-tab-activities'));
    expect(screen.getByText('Matcha catch-up after ceramics class')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('contact-tab-reminders'));
    expect(screen.getByText('Visit Clara art walk booth')).toBeInTheDocument();
  });

  it('preserves local CRM contacts/notes on transient disconnect nimi:scope-change({ scope: null, retained: true }) while aborting active AI ops', () => {
    const fakeShell = document.createElement('div') as unknown as HTMLElement & {
      scope: unknown;
    };
    fakeShell.scope = null;

    const onTransient = vi.fn();
    const stop = startPassiveNimiLifecycleObserver({
      onTransientDisconnect: onTransient,
      resolveShell: async () => fakeShell as never,
    });

    // Render app and mutate local CRM state
    render(<App />);
    fireEvent.change(screen.getByTestId('quick-journal-title'), {
      target: { value: 'Sunny picnic with Clara' },
    });
    fireEvent.click(screen.getByTestId('quick-journal-submit'));

    const cancelSpy = vi.fn();
    registerActiveNimiOperation(cancelSpy);
    expect(getActiveNimiOperationCount()).toBe(1);

    // Wait a tick for async resolveShell attach, then fire transient disconnect
    return waitFor(() => {
      fakeShell.dispatchEvent(
        new CustomEvent('nimi:scope-change', {
          detail: { scope: null, retained: true, reason: 'transient-disconnect' },
        }),
      );
      expect(cancelSpy).toHaveBeenCalled();
      expect(onTransient).toHaveBeenCalled();
    }).finally(() => {
      // Local vault data remains completely intact
      const stored = window.localStorage.getItem('monica.nimi.vault.v1') ?? '';
      expect(stored).toContain('Clara');
      expect(stored).toContain('Sunny picnic with Clara');
      stop();
    });
  });
});
