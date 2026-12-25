import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiAnalystPage } from '../AiAnalystPage';

afterEach(() => vi.unstubAllGlobals());

const respond = (post: () => Response) =>
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => (init?.method === 'POST' ? post() : Response.json({ configured: false, model: 'm' }))));

describe('AI Analyst page', () => {
  it('says when the AI is not set up and shows server errors', async () => {
    respond(() => Response.json({ error: { message: 'No price data was found for ZZZZ.', code: 'BAD_INPUT' } }, { status: 400 }));
    render(<AiAnalystPage />);
    expect(await screen.findByText(/not set up yet/i)).toBeDefined();
    fireEvent.click(screen.getByText('Write report'));
    expect((await screen.findByRole('alert')).textContent).toContain('ZZZZ');
  });

  it('shows a report with the number check result', async () => {
    respond(() => Response.json({
      asset: { symbol: 'AAPL', name: 'Apple Inc.', currency: 'USD' }, metrics: { last_close: 345.67, annualized_volatility_pct: 25.3 }, model: 'test-model',
      number_check: { checked: 4, matched: 4, unmatched: [] },
      analysis: { headline: 'A calm year', risk_level: 'High', trend: 't', risk: 'r', versus_market: 'v', strengths: ['s'], risks: ['k'], watch_next: ['w'] },
    }));
    render(<AiAnalystPage />);
    fireEvent.click(screen.getByText('Write report'));
    expect(await screen.findByText('A calm year')).toBeDefined();
    expect(screen.getByText('25.3%')).toBeDefined();
    expect(screen.getByText(/all 4 figures match/)).toBeDefined();
  });
});
