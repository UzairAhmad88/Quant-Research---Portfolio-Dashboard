import { DashboardOverviewResponse } from '../types/dashboard';
import { apiFetch } from './api';
import { backtestPerformance, portfolioAnalytics, quote, storedBacktests } from '../lib/analytics';
import { SEED_INSTRUMENTS, getHistoricalBars, getStoredPortfolios } from '../lib/realLifeEngine';

/** Overview calculated in the browser when no backend is running. */
function localOverview(): DashboardOverviewResponse {
  const portfolios = getStoredPortfolios();
  const totals = portfolios.map((p) => portfolioAnalytics(p.id).summary);
  const value = totals.reduce((s, t) => s + t.current_portfolio_value, 0);
  const capital = totals.reduce((s, t) => s + t.initial_capital, 0);
  const backtests = storedBacktests();
  return {
    summary: {
      tracked_instruments_count: SEED_INSTRUMENTS.length, portfolios_count: portfolios.length,
      strategy_configurations_count: new Set(backtests.map((b) => b.strategy_configuration_id)).size,
      completed_backtests_count: backtests.length,
    },
    system_status: { data_status: 'Good', backend_status: 'NOT DEPLOYED', database_connected: false, last_updated: new Date().toISOString() },
    market_data_snapshot: SEED_INSTRUMENTS.map((i) => {
      const q = quote(i.symbol);
      return {
        id: i.id, symbol: i.symbol, name: i.name, asset_type: i.asset_type, exchange: i.exchange,
        observation_count: getHistoricalBars(i.symbol).length, data_quality: q.live ? 'Good' : 'Simulated',
        freshness_label: `Latest close: ${q.date}`, freshness_state: q.live ? 'FRESH' : 'STALE', latest_price: q.price,
      };
    }) as DashboardOverviewResponse['market_data_snapshot'],
    portfolio_snapshot: {
      active_portfolios_count: portfolios.length, total_portfolio_value: value,
      total_portfolio_return_pct: capital ? (value / capital - 1) * 100 : 0, total_cash: totals.reduce((s, t) => s + t.cash, 0),
      total_positions_count: portfolios.reduce((s, p) => s + (p.holdings?.length ?? 0), 0),
      portfolios: portfolios.map((p) => ({
        id: p.id, name: p.name, initial_capital: p.initial_capital, positions_count: p.holdings?.length ?? 0, created_at: p.created_at,
      })) as DashboardOverviewResponse['portfolio_snapshot']['portfolios'],
    },
    strategy_snapshot: { strategy_configurations_count: 0, recent_signals: [] },
    recent_backtests: backtests.slice(0, 5).map((b) => {
      const perf = backtestPerformance(b.id);
      return {
        id: b.id, instrument_symbol: b.symbol ?? '', strategy_name: b.name ?? '', period: `${b.start_date} to ${b.end_date}`, status: b.status,
        total_return_pct: perf.returns.total_return * 100, max_drawdown_pct: (perf.drawdown.max_drawdown ?? 0) * 100,
        trade_count: perf.trading.trade_count, completed_at: b.completed_at ?? b.created_at,
      };
    }) as DashboardOverviewResponse['recent_backtests'],
    recent_activity: [],
  };
}

export async function fetchDashboardOverview(): Promise<DashboardOverviewResponse> {
  try {
    return await apiFetch<DashboardOverviewResponse>('/dashboard/overview');
  } catch {
    return localOverview();
  }
}
