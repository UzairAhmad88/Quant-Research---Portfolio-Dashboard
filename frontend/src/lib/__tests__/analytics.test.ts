import { afterEach, describe, expect, it, vi } from 'vitest';
import * as A from '../analytics';
import { dataSourceOf, ensureBars, normalizeSymbol, refreshBars } from '../realLifeEngine';

afterEach(() => vi.unstubAllGlobals());

const rows = Array.from({ length: 600 }, (_, i) => {
  const p = 100 + i / 10 + 8 * Math.sin(i / 20);
  return [new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10), p, p + 1, p - 1, p, p, 1000];
});

describe('analytics', () => {
  it('normalises symbols', () => {
    expect(normalizeSymbol('inst-aapl')).toBe('AAPL');
    expect(normalizeSymbol('inst-btcusd')).toBe('BTC/USD');
  });

  it('labels data as simulated until real prices arrive', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await ensureBars('MSFT');
    expect(dataSourceOf('MSFT')).toBe('simulated');
    expect(A.dataLineage('MSFT').lineage.provider).toMatch(/simulated/i);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ fetched_at: 'x', results: { MSFT: { name: 'Microsoft', type: 'EQUITY', exchange: 'N', rows } } })));
    await refreshBars('MSFT');
    expect(dataSourceOf('MSFT')).toBe('live');
    expect(A.quote('MSFT').price).toBe(rows[599][4]);
  });

  it('portfolio weights total 100% and value equals holdings plus cash', () => {
    const p = A.portfolioAnalytics('');
    expect(p.allocation.reduce((s, a) => s + a.weight, 0)).toBeCloseTo(100);
    expect(p.summary.current_portfolio_value).toBeCloseTo(p.summary.current_invested_value + p.summary.cash);
  });

  it('gives risk figures as fractions', () => {
    const r = A.riskAnalysis('AAPL');
    expect(r.var.historical_pct).toBeGreaterThan(0);
    expect(r.var.historical_pct).toBeLessThan(0.3);
    expect(r.expected_shortfall.historical_es_pct).toBeGreaterThanOrEqual(r.var.historical_pct);
  });

  it('runs, stores and reports a backtest consistently', () => {
    const bt = A.runBacktest({ instrument_id: 'inst-aapl', strategy_configuration_id: 'ma-ema-10-30', initial_capital: 5000 } as never);
    const perf = A.backtestPerformance(bt.id);
    expect(A.findBacktest(bt.id).id).toBe(bt.id);
    expect(perf.final_portfolio_value).toBeCloseTo(5000 * (1 + perf.returns.total_return), 4);
    expect(A.backtestReport(bt.id).strategy).toMatchObject({ ma_type: 'EMA', fast_window: 10, slow_window: 30 });
    expect(A.backtestEquity(bt.id).equity_series.at(-1)!.portfolio_value).toBeCloseTo(perf.final_portfolio_value);
  });

  it('regime shares total 100% and every feature is computable', () => {
    const shares = Object.values(A.marketRegimes('AAPL').regime_summary).reduce((s, r) => s + r.percentage, 0);
    expect(shares).toBeCloseTo(100);
    for (const f of ['rsi_14', 'roc_10', 'macd', 'volatility_20', 'atr_14', 'bb_pct_b', 'volume_ratio_20', 'return_log']) {
      expect(Number.isFinite(A.exploreFeature('AAPL', f).statistics.mean)).toBe(true);
    }
  });
});
