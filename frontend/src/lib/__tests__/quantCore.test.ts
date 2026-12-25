import { describe, expect, it } from 'vitest';
import {
  bootstrapMonteCarlo, correlation, maCrossoverBacktest, maxDrawdown, portfolioSnapshot, returnStats, sma, tailRisk, type Bar,
} from '../quantCore.mjs';

const bars = (prices: number[]): Bar[] => prices.map((p, i) => ({
  timestamp: new Date(Date.UTC(2024, 0, 1 + i)).toISOString(), open: p, high: p, low: p, close: p, adjusted_close: p, volume: 1,
}));

describe('quantCore', () => {
  it('matches hand-calculated basics', () => {
    expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]);
    expect(maxDrawdown([100, 120, 90, 130])).toBeCloseTo(-0.25);
    expect(correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(returnStats([0.1, -0.1]).total_return).toBeCloseTo(-0.01);
  });

  it('reports tail risk as positive losses, with ES at least as large as VaR', () => {
    const r = Array.from({ length: 100 }, (_, i) => (i - 50) / 1000);
    const { var: v, es } = tailRisk(r, 0.95);
    expect(v).toBeGreaterThan(0);
    expect(es).toBeGreaterThanOrEqual(v);
  });

  it('fills a signal on the next bar, never on the signal bar', () => {
    const { events } = maCrossoverBacktest(bars([10, 9, 8, 7, 8, 10, 12, 14, 13, 10, 7, 5, 5, 5]), { fast: 2, slow: 3, capital: 1000 });
    expect(events.length).toBeGreaterThanOrEqual(2);
    for (const e of events.filter((x) => x.execution_reason === 'SIGNAL')) {
      expect(Date.parse(e.execution_timestamp)).toBeGreaterThan(Date.parse(e.signal_timestamp));
    }
  });

  it('keeps the account balanced and makes costs reduce the result', () => {
    const b = bars(Array.from({ length: 200 }, (_, i) => 100 + 15 * Math.sin(i / 9)));
    const free = maCrossoverBacktest(b, { fast: 3, slow: 10, capital: 1000 });
    const paid = maCrossoverBacktest(b, { fast: 3, slow: 10, capital: 1000, commission: 0.01 });
    for (const s of free.states) expect(s.portfolio_value).toBeCloseTo(s.cash + s.position_value, 6);
    expect(free.trades.reduce((sum, t) => sum + t.net_pnl, 1000)).toBeCloseTo(free.metrics.final_value, 4);
    expect(paid.metrics.final_value).toBeLessThan(free.metrics.final_value);
  });

  it('gives risk shares that add up to 100%', () => {
    const wave = (k: number) => bars(Array.from({ length: 120 }, (_, i) => 100 + 10 * Math.sin(i / k) + i / 10));
    const s = portfolioSnapshot(['A', 'B'], [0.6, 0.4], [wave(5), wave(8)], wave(6));
    const total = s.holdings.reduce((x: number, h: { risk_contribution_pct: number }) => x + h.risk_contribution_pct, 0);
    expect(total).toBeCloseTo(100, 0);
  });

  it('repeats the same Monte Carlo result for the same seed', () => {
    const run = () => bootstrapMonteCarlo([0.01, -0.01, 0.02], { paths: 50, horizon: 20, seed: 7 }).terminal;
    expect(run()).toEqual(run());
  });
});
