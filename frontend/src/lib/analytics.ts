/**
 * Client-side analytics. Every figure is calculated from the loaded price history with the
 * shared functions in quantCore.mjs; nothing here is hard-coded or random.
 * Ratios are fractions (0.12 = 12%) unless a field name ends in `_pct` or says "percent"/"weight".
 */
import type {
  CorrelationMatrixResponse, CorrelationPairwiseResponse, MovingAverageStrategyResponse, MultiVolatilityResponse,
  OHLCVItem, PortfolioAnalyticsResponse, RollingCorrelationResponse, SingleVolatilityResponse,
} from './apiClient';
import type {
  DataLineage, FeatureExplorationResult, MonteCarloResult, ParameterSweepResult, RegimeAnalysisResult, RiskAnalysisResult,
} from '../services/workstationService';
import type {
  Backtest, BacktestCreatePayload, BacktestDrawdownPeriods, BacktestDrawdownSeries, BacktestEquityData,
  BacktestPerformanceMetrics, BacktestReport, CompletedTrade, DrawdownPeriod, PortfolioState, TradeEvent,
} from '../types/backtest';
import {
  RISK_FREE_RATE, adjClose, alignedReturns, benchmarkStats, bootstrapMonteCarlo, correlation, drawdownSeries, ema,
  histogram, maCrossoverBacktest, mean, quantile, returnStats, rsi, simpleReturns, sma, std, tailRisk, type SimResult,
} from './quantCore.mjs';
import {
  dataSourceOf, filterBarsByDate, getHistoricalBars, getStoredPortfolios, instrumentInfo, normalizeSymbol,
} from './realLifeEngine';

const periodsPerYear = (sym: string) => (instrumentInfo(sym).asset_type === 'CRYPTO' ? 365 : 252);
const qualityOf = (...syms: string[]) => (syms.every((s) => dataSourceOf(s) === 'live') ? 'GOOD' : 'SIMULATED');
const qualityWarnings = (...syms: string[]) =>
  syms.filter((s) => dataSourceOf(s) !== 'live').map((s) => `${s}: live prices unavailable, simulated sample data shown.`);
const returnsOf = (bars: OHLCVItem[], log = false) => {
  const r = simpleReturns(bars.map(adjClose));
  return log ? r.map((x) => Math.log(1 + x)) : r;
};
const dateOf = (b: { timestamp: string }) => b.timestamp.slice(0, 10);

// --- Portfolio -------------------------------------------------------------

export function portfolioAnalytics(portfolioId: string): PortfolioAnalyticsResponse {
  const portfolios = getStoredPortfolios();
  const port = portfolios.find((p) => p.id === portfolioId) || portfolios[0];
  const held = port.holdings || [];
  const invested = held.reduce((s, h) => s + h.quantity * h.entry_price, 0);
  const capital = Math.max(port.initial_capital || 0, invested);
  const cash = capital - invested;

  const priceMaps = held.map((h) => new Map(getHistoricalBars(h.symbol).map((b) => [dateOf(b), b.close])));
  const lastPrices = held.map((h) => getHistoricalBars(h.symbol).at(-1)!.close);
  const currentInvested = held.reduce((s, h, i) => s + h.quantity * lastPrices[i], 0);
  const total = currentInvested + cash;

  const holdings = held.map((h, i) => {
    const initial = h.quantity * h.entry_price;
    const current = h.quantity * lastPrices[i];
    return {
      holding_id: h.id, instrument_id: h.instrument_id, symbol: h.symbol, name: h.name, asset_type: h.asset_type,
      quantity: h.quantity, entry_price: h.entry_price, current_price: lastPrices[i],
      initial_value: initial, current_value: current,
      invested_weight: currentInvested ? (current / currentInvested) * 100 : 0,
      total_weight: total ? (current / total) * 100 : 0,
      target_weight: h.target_weight,
      pnl_amount: current - initial,
      pnl_percent: initial ? (current / initial - 1) * 100 : 0,
      contribution_percent: capital ? ((current - initial) / capital) * 100 : 0,
    };
  });

  const colors = ['#14532D', '#D97706', '#2563EB', '#7C3AED', '#0891B2', '#BE185D', '#65A30D'];
  const allocation: PortfolioAnalyticsResponse['allocation'] = holdings.map((h, i) => ({
    label: h.symbol, symbol: h.symbol, value: h.current_value, weight: h.total_weight, color: colors[i % colors.length],
  }));
  if (cash > 0) allocation.push({ label: 'Cash (USD)', symbol: 'USD', value: cash, weight: (cash / total) * 100, color: '#64748B' });

  // Mark to market on every trading day; before its entry date a holding counts at cost (as cash).
  const start = held.map((h) => (h.entry_date ?? '').slice(0, 10)).sort()[0];
  const seen = held.map((h) => h.entry_price);
  const performance: PortfolioAnalyticsResponse['performance_series'] = [];
  for (const bar of getHistoricalBars('SPY')) {
    const d = dateOf(bar);
    if (!start || d < start) continue;
    const value = held.reduce((s, h, i) => {
      if (d < (h.entry_date ?? '').slice(0, 10)) return s + h.quantity * h.entry_price;
      seen[i] = priceMaps[i].get(d) ?? seen[i];
      return s + h.quantity * seen[i];
    }, 0);
    performance.push({
      timestamp: bar.timestamp, portfolio_value: value + cash, invested_value: value,
      cumulative_return: capital ? (value + cash) / capital - 1 : 0,
    });
  }

  const syms = held.map((h) => h.symbol);
  return {
    portfolio_id: port.id, name: port.name, base_currency: port.base_currency, price_source: 'close',
    quality_status: qualityOf(...syms), quality_warnings: qualityWarnings(...syms),
    summary: {
      initial_capital: capital, initial_invested_value: invested, cash,
      current_invested_value: currentInvested, current_portfolio_value: total,
      total_pnl: total - capital, total_return: capital ? total / capital - 1 : 0,
    },
    holdings, allocation, performance_series: performance,
  };
}

// --- Correlation -----------------------------------------------------------

const describe = (c: number) =>
  c > 0.8 ? 'Strong positive correlation' : c > 0.5 ? 'Moderate positive correlation' : c > 0.1 ? 'Weak positive correlation'
    : c > -0.1 ? 'Virtually uncorrelated' : 'Inverse / negative correlation';

export function correlationMatrix(params: {
  instrument_ids: string[]; start_date?: string; end_date?: string; return_type?: string;
}): CorrelationMatrixResponse {
  const ids = params.instrument_ids.length ? params.instrument_ids : ['inst-aapl', 'inst-msft', 'inst-nvda', 'inst-spy'];
  const symbols = ids.map(normalizeSymbol);
  const log = params.return_type === 'log';
  const { returns } = alignedReturns(symbols.map((s) => filterBarsByDate(getHistoricalBars(s), params.start_date, params.end_date)));
  const rets = log ? returns.map((r) => r.map((x) => Math.log(1 + x))) : returns;
  const matrix = rets.map((a, i) => rets.map((b, j) => (i === j ? 1 : Number(correlation(a, b).toFixed(4)))));
  const pairwise: CorrelationMatrixResponse['pairwise'] = [];
  symbols.forEach((a, i) => symbols.forEach((b, j) => {
    if (i !== j) pairwise.push({ symbol_a: a, symbol_b: b, correlation: matrix[i][j], observations: rets[i].length, interpretation: describe(matrix[i][j]) });
  }));
  return {
    instruments: symbols, instrument_ids: ids, method: 'pearson', return_type: params.return_type || 'simple',
    price_source: 'adjusted', alignment: 'common_intersection', matrix, pairwise,
    quality_status: qualityOf(...symbols), quality_warnings: qualityWarnings(...symbols),
  };
}

export function pairwiseCorrelation(params: {
  instrument_a: string; instrument_b: string; start_date?: string; end_date?: string;
}): CorrelationPairwiseResponse {
  const syms = [params.instrument_a, params.instrument_b].map(normalizeSymbol);
  const { dates, returns: [a, b] } = alignedReturns(syms.map((s) => filterBarsByDate(getHistoricalBars(s), params.start_date, params.end_date)));
  const c = correlation(a, b);
  return {
    instrument_a: params.instrument_a, instrument_b: params.instrument_b, symbol_a: syms[0], symbol_b: syms[1],
    correlation: Number(c.toFixed(4)), observations: a.length, interpretation: describe(c), min_observations_met: a.length >= 30,
    return_type: 'simple', price_source: 'adjusted', quality_status: qualityOf(...syms), quality_warnings: qualityWarnings(...syms),
    scatter_points: dates.map((d, i) => ({ timestamp: d, return_a: Number(a[i].toFixed(4)), return_b: Number(b[i].toFixed(4)) })),
  };
}

export function rollingCorrelation(params: {
  instrument_a: string; instrument_b: string; window?: number; start_date?: string; end_date?: string;
}): RollingCorrelationResponse {
  const syms = [params.instrument_a, params.instrument_b].map(normalizeSymbol);
  const window = params.window || 60;
  const { dates, returns: [a, b] } = alignedReturns(syms.map((s) => filterBarsByDate(getHistoricalBars(s), params.start_date, params.end_date)));
  const series: RollingCorrelationResponse['series'] = [];
  for (let i = window; i <= a.length; i++) {
    series.push({ timestamp: dates[i - 1], correlation: Number(correlation(a.slice(i - window, i), b.slice(i - window, i)).toFixed(4)) });
  }
  return {
    instrument_a: params.instrument_a, instrument_b: params.instrument_b, symbol_a: syms[0], symbol_b: syms[1], window,
    return_type: 'simple', price_source: 'adjusted', quality_status: qualityOf(...syms), quality_warnings: qualityWarnings(...syms), series,
  };
}

// --- Volatility ------------------------------------------------------------

const semiDeviation = (rets: number[], sign: 1 | -1) =>
  Math.sqrt(mean(rets.map((r) => Math.max(sign * r, 0) ** 2)));

export function volatility(params: {
  instrument_id?: string; instrument_ids?: string[]; start_date?: string; end_date?: string;
  return_type?: string; rolling_window?: number; annualized?: boolean;
}): SingleVolatilityResponse | MultiVolatilityResponse {
  const log = params.return_type === 'log';
  const load = (id: string) => {
    const sym = normalizeSymbol(id);
    const bars = filterBarsByDate(getHistoricalBars(sym), params.start_date, params.end_date);
    const rets = returnsOf(bars, log);
    const ppy = periodsPerYear(sym);
    return { sym, info: instrumentInfo(sym), bars, rets, ppy, k: Math.sqrt(ppy) };
  };
  if (params.instrument_ids?.length) {
    return {
      return_type: params.return_type || 'simple', price_source: 'adjusted',
      instruments: params.instrument_ids.map((id) => {
        const { sym, info, rets, ppy, k } = load(id);
        return {
          instrument_id: id, symbol: sym, name: info.name, asset_type: info.asset_type, observation_count: rets.length,
          daily_volatility: std(rets), annualized_volatility: std(rets) * k,
          upside_volatility: semiDeviation(rets, 1) * k, downside_volatility: semiDeviation(rets, -1) * k,
          annualization_factor: ppy, is_sufficient: rets.length >= 30, message: null,
        };
      }),
    };
  }
  const { sym, info, bars, rets, ppy, k } = load(params.instrument_id || 'AAPL');
  const window = params.rolling_window || 30;
  const scale = params.annualized === false ? 1 : k;
  const rolling: SingleVolatilityResponse['rolling_series'] = [];
  for (let i = window; i <= rets.length; i++) {
    rolling.push({ timestamp: bars[i].timestamp, rolling_volatility: std(rets.slice(i - window, i)) * scale });
  }
  return {
    instrument_id: params.instrument_id || `inst-${sym.toLowerCase()}`, symbol: sym, name: info.name, asset_type: info.asset_type,
    price_source: 'adjusted', return_type: params.return_type || 'simple', rolling_window: window, annualized: params.annualized !== false,
    quality_status: qualityOf(sym), is_sufficient: rets.length >= window,
    summary: {
      daily_volatility: std(rets), annualized_volatility: std(rets) * k,
      upside_volatility: semiDeviation(rets, 1) * k, downside_volatility: semiDeviation(rets, -1) * k,
      observation_count: rets.length, annualization_factor: ppy,
    },
    rolling_series: rolling,
    distribution: {
      summary: {
        mean: mean(rets), median: quantile(rets, 0.5), min: Math.min(...rets), max: Math.max(...rets), std_dev: std(rets),
        positive_observations: rets.filter((r) => r > 0).length, negative_observations: rets.filter((r) => r < 0).length,
        zero_observations: rets.filter((r) => r === 0).length, total_observations: rets.length,
      },
      histogram: histogram(rets, 20).map((b) => ({
        bin_start: b.bin_start, bin_end: b.bin_end, bin_center: (b.bin_start + b.bin_end) / 2, count: b.count, frequency_pct: b.percentage,
      })),
    },
  };
}

// --- Moving average signals ------------------------------------------------

export function movingAverageStrategy(params: {
  instrument_id: string; start_date?: string; end_date?: string; fast_window?: number; slow_window?: number; ma_type?: string;
}): MovingAverageStrategyResponse {
  const sym = normalizeSymbol(params.instrument_id);
  const fast = params.fast_window || 20;
  const slow = params.slow_window || 50;
  const type = (params.ma_type || 'sma').toUpperCase() === 'EMA' ? 'EMA' : 'SMA';
  const info = instrumentInfo(sym);
  const all = getHistoricalBars(sym);
  const prices = all.map(adjClose);
  const avg = type === 'EMA' ? ema : sma;
  const f = avg(prices, fast);
  const s = avg(prices, slow);
  const series: MovingAverageStrategyResponse['series'] = [];
  const crossovers: MovingAverageStrategyResponse['crossovers'] = [];
  all.forEach((b, i) => {
    const d = dateOf(b);
    if ((params.start_date && d < params.start_date.slice(0, 10)) || (params.end_date && d > params.end_date.slice(0, 10))) return;
    const ready = f[i] !== null && s[i] !== null;
    series.push({ timestamp: b.timestamp, price: prices[i], fast_ma: f[i], slow_ma: s[i], signal: !ready ? 'HOLD' : f[i]! > s[i]! ? 'BUY' : 'SELL' });
    if (i > 0 && ready && f[i - 1] !== null && s[i - 1] !== null) {
      const now = f[i]! > s[i]!;
      if (now !== f[i - 1]! > s[i - 1]!) {
        crossovers.push({ timestamp: b.timestamp, event_type: now ? 'BULLISH' : 'BEARISH', signal: now ? 'BUY' : 'SELL', price: prices[i], fast_ma: f[i]!, slow_ma: s[i]! });
      }
    }
  });
  const last = crossovers.at(-1);
  const sufficient = prices.length > slow;
  return {
    summary: {
      instrument_id: params.instrument_id, strategy_configuration_id: `ma-${type.toLowerCase()}-${fast}-${slow}`,
      symbol: sym, name: info.name, asset_type: info.asset_type, price_source: 'adjusted', ma_type: type,
      fast_window: fast, slow_window: slow, start_date: series[0]?.timestamp, end_date: series.at(-1)?.timestamp,
      observation_count: series.length, current_signal: series.at(-1)?.signal ?? 'HOLD',
      latest_signal_event: last?.event_type ?? 'NEUTRAL', last_crossover: last?.timestamp ?? null,
      bullish_crossover_count: crossovers.filter((c) => c.signal === 'BUY').length,
      bearish_crossover_count: crossovers.filter((c) => c.signal === 'SELL').length,
    },
    crossovers, series, quality_status: qualityOf(sym), quality_warning: qualityWarnings(sym)[0] ?? null,
    is_sufficient: sufficient, message: sufficient ? null : `At least ${slow + 1} daily prices are needed.`,
  };
}

// --- Risk ------------------------------------------------------------------

export function riskAnalysis(symbol: string, benchmark = 'SPY', confidence = 0.95, portfolioValue = 1_000_000): RiskAnalysisResult {
  const sym = normalizeSymbol(symbol);
  const { returns } = alignedReturns([getHistoricalBars(sym), getHistoricalBars(benchmark)]);
  const [rets, bench] = returns.map((r) => r.slice(-504));
  const ppy = periodsPerYear(sym);
  const s = returnStats(rets, ppy);
  const tail = tailRisk(rets, confidence);
  const z = confidence >= 0.99 ? 2.326 : 1.645;
  const parametric = Math.max(z * s.daily_volatility - mean(rets), 0);
  const wealth = rets.reduce<number[]>((w, r) => [...w, w[w.length - 1] * (1 + r)], [1]);
  const b = benchmarkStats(rets, bench, ppy);
  return {
    methodology: {
      confidence_level: confidence, confidence_label: `${(confidence * 100).toFixed(0)}%`, horizon: '1-Day',
      sample_size: rets.length, portfolio_value: portfolioValue, risk_free_rate: RISK_FREE_RATE,
    },
    var: {
      historical_pct: tail.var, historical_dollars: tail.var * portfolioValue,
      parametric_pct: parametric, parametric_dollars: parametric * portfolioValue,
    },
    expected_shortfall: { historical_es_pct: tail.es, historical_es_dollars: tail.es * portfolioValue },
    volatility: {
      daily: s.daily_volatility, annualized: s.annualized_volatility,
      downside_deviation_daily: s.downside_daily, downside_deviation_annualized: s.downside_annualized,
    },
    drawdown: { maximum_drawdown: s.max_drawdown, average_drawdown: mean(drawdownSeries(wealth)) },
    ratios: { sharpe_ratio: s.sharpe, sortino_ratio: s.sortino, calmar_ratio: s.calmar },
    benchmark_analytics: {
      beta: b.beta, alpha_annualized: b.alpha, correlation: b.correlation,
      tracking_error: b.tracking_error, information_ratio: b.information_ratio,
    },
  };
}

// --- Monte Carlo -----------------------------------------------------------

export function monteCarlo(symbol: string, paths = 1000, capital = 100_000): MonteCarloResult {
  const sym = normalizeSymbol(symbol);
  const horizon = periodsPerYear(sym);
  const rets = returnsOf(getHistoricalBars(sym)).slice(-horizon * 3);
  const { curves, terminal, drawdowns } = bootstrapMonteCarlo(rets, { paths, horizon, capital });
  const terminalReturns = terminal.map((v) => (v / capital - 1) * 100);
  return {
    simulation_count: paths, horizon_periods: horizon, initial_capital: capital, random_seed: 42,
    terminal_value: { mean: mean(terminal), median: quantile(terminal, 0.5), p5_worst_case: quantile(terminal, 0.05), p95_best_case: quantile(terminal, 0.95) },
    max_drawdown: { median: quantile(drawdowns, 0.5), p5_severe_drawdown: quantile(drawdowns, 0.05), p95_mild_drawdown: quantile(drawdowns, 0.95) },
    confidence_curves: curves,
    terminal_return_distribution: histogram(terminalReturns, 10).map((b) => ({ ...b, bin_label: `${b.bin_start.toFixed(0)}% to ${b.bin_end.toFixed(0)}%` })),
    methodology: `Bootstrap resampling of the last ${rets.length} daily returns, ${paths.toLocaleString()} paths, fixed seed.`,
  };
}

// --- Regimes ---------------------------------------------------------------

export function marketRegimes(symbol: string, fastMA = 50, slowMA = 200, volLookback = 20): RegimeAnalysisResult {
  const sym = normalizeSymbol(symbol);
  const ppy = periodsPerYear(sym);
  const bars = getHistoricalBars(sym);
  const prices = bars.map(adjClose);
  const rets = simpleReturns(prices);
  const f = sma(prices, fastMA);
  const s = sma(prices, slowMA);
  const vol = prices.map((_, i) => (i >= volLookback ? std(rets.slice(i - volLookback, i)) * Math.sqrt(ppy) : null));
  const from = Math.max(slowMA - 1, volLookback, prices.length - 756);
  const turbulent = quantile(vol.slice(from).filter((v): v is number => v !== null), 0.85);
  const label = (i: number) => {
    if (vol[i]! > turbulent) return 'HIGH_VOL_TURBULENCE';
    if (f[i]! > s[i]! && prices[i] > s[i]!) return 'BULL_TREND';
    if (f[i]! < s[i]! && prices[i] < s[i]!) return 'BEAR_TREND';
    return 'SIDEWAYS_CONSOLIDATION';
  };
  const series: RegimeAnalysisResult['time_series'] = [];
  const buckets: Record<string, number[]> = { BULL_TREND: [], BEAR_TREND: [], SIDEWAYS_CONSOLIDATION: [], HIGH_VOL_TURBULENCE: [] };
  for (let i = from; i < prices.length; i++) {
    const regime = label(i);
    buckets[regime].push(rets[i - 1]);
    series.push({ timestamp: bars[i].timestamp, price: prices[i], regime, volatility: vol[i]! });
  }
  const regime_summary: RegimeAnalysisResult['regime_summary'] = {};
  for (const [name, r] of Object.entries(buckets)) {
    const annual = mean(r) * ppy;
    const v = std(r) * Math.sqrt(ppy);
    regime_summary[name] = {
      count: r.length, percentage: series.length ? (r.length / series.length) * 100 : 0,
      annualized_return: annual, annualized_volatility: v, sharpe_ratio: v > 0 ? (annual - RISK_FREE_RATE) / v : 0,
    };
  }
  return {
    methodology: 'Rule based: price and moving-average trend, with the top 15% of rolling volatility marked as turbulence.',
    parameters: { fast_ma: fastMA, slow_ma: slowMA, volatility_lookback: volLookback },
    regime_summary, time_series: series,
    observations: `${sym}: ${series.length} trading days classified. Describes the past; it does not forecast.`,
  };
}

// --- Parameter sweep -------------------------------------------------------

const SWEEP_COST = 0.001;

export function parameterSweep(symbol: string, fastRange = [10, 20, 30, 40, 50], slowRange = [50, 100, 150, 200]): ParameterSweepResult {
  const sym = normalizeSymbol(symbol);
  const bars = getHistoricalBars(sym);
  // The same start date for every pair, after the longest average is ready, keeps results comparable.
  const start = dateOf(bars[Math.min(Math.max(...slowRange), bars.length - 3)]);
  const matrix = fastRange.flatMap((fast) => slowRange.filter((slow) => fast < slow).map((slow) => {
    const { metrics: m } = maCrossoverBacktest(bars, { fast, slow, start, commission: SWEEP_COST, periodsPerYear: periodsPerYear(sym), riskFree: RISK_FREE_RATE });
    return {
      fast_window: fast, slow_window: slow, total_return_pct: m.total_return * 100,
      annualized_volatility_pct: m.annualized_volatility * 100, sharpe_ratio: m.sharpe,
      max_drawdown_pct: m.max_drawdown * 100, trade_count: m.trade_count,
    };
  }));
  return {
    tested_combinations_count: matrix.length, fast_range: fastRange, slow_range: slowRange,
    best_combination: matrix.reduce((a, b) => (b.sharpe_ratio > a.sharpe_ratio ? b : a)), matrix,
    methodology: `Backtests from ${start} with ${SWEEP_COST * 100}% cost per side and next-day execution.`,
  };
}

// --- Feature explorer ------------------------------------------------------

function featureSeries(name: string, bars: OHLCVItem[], window: number, ppy: number): (number | null)[] {
  const p = bars.map(adjClose);
  const ret = [null, ...simpleReturns(p)] as (number | null)[];
  const rolling = (values: (number | null)[], w: number, fn: (xs: number[]) => number) =>
    values.map((_, i) => {
      const xs = values.slice(Math.max(0, i - w + 1), i + 1);
      return xs.length === w && xs.every((x) => x !== null) ? fn(xs as number[]) : null;
    });
  if (name.startsWith('rsi')) return rsi(p, window);
  if (name.startsWith('roc')) return p.map((x, i) => (i >= window ? (x / p[i - window] - 1) * 100 : null));
  if (name.startsWith('macd')) {
    const a = ema(p, 12);
    const b = ema(p, 26);
    return p.map((_, i) => (a[i] !== null && b[i] !== null ? a[i]! - b[i]! : null));
  }
  if (name.startsWith('volatility')) return rolling(ret, window, (xs) => std(xs) * Math.sqrt(ppy) * 100);
  if (name.startsWith('atr')) {
    const tr = bars.map((b, i) => (i ? Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)) : null));
    return rolling(tr, window, mean);
  }
  if (name.startsWith('bb')) return rolling(p, window, (xs) => { const sd = std(xs); return sd ? (xs[xs.length - 1] - (mean(xs) - 2 * sd)) / (4 * sd) : 0.5; });
  if (name.startsWith('volume')) return rolling(bars.map((b) => b.volume), window, (xs) => (mean(xs) ? xs[xs.length - 1] / mean(xs) : 0));
  return ret.map((r) => (r === null ? null : Math.log(1 + r) * 100));
}

export function exploreFeature(symbol: string, name: string, window = 14): FeatureExplorationResult {
  const sym = normalizeSymbol(symbol);
  const bars = getHistoricalBars(sym);
  const raw = featureSeries(name, bars, window, periodsPerYear(sym));
  const from = Math.max(0, bars.length - 504);
  const points = raw.map((value, i) => ({ value, i })).filter((x): x is { value: number; i: number } => x.i >= from && x.value !== null);
  const values = points.map((x) => x.value);
  const m = mean(values);
  const sd = std(values);
  const moment = (k: number) => (sd ? mean(values.map((v) => ((v - m) / sd) ** k)) : 0);
  const p = bars.map(adjClose);
  const known = points.filter((x) => x.i < p.length - 1);
  return {
    feature: name, window,
    statistics: {
      mean: m, median: quantile(values, 0.5), std: sd, min: Math.min(...values), max: Math.max(...values),
      skewness: moment(3), kurtosis: moment(4),
      forward_return_correlation: correlation(known.map((x) => x.value), known.map((x) => p[x.i + 1] / p[x.i] - 1)),
      sample_size: values.length,
    },
    distribution: histogram(values, 10).map((b) => ({ ...b, bin_label: `${b.bin_start.toFixed(1)}` })),
    time_series: points.slice(-120).map((x) => ({ timestamp: bars[x.i].timestamp, value: x.value })),
    description: `${name} on ${sym}, calculated from ${values.length} daily observations.`,
  };
}

// --- Backtesting -----------------------------------------------------------

const BACKTESTS_KEY = 'quant_dashboard_backtests_v2';
const EXAMPLES = [
  { id: 'bt-1', sym: 'AAPL', fast: 20, slow: 50, start: '2024-01-01' },
  { id: 'bt-2', sym: 'SPY', fast: 50, slow: 200, start: '2024-01-01' },
  { id: 'bt-3', sym: 'NVDA', fast: 20, slow: 50, start: '2024-01-01' },
  { id: 'bt-4', sym: 'QQQ', fast: 10, slow: 50, start: '2024-01-01' },
  { id: 'bt-5', sym: 'MSFT', fast: 20, slow: 100, start: '2024-01-01' },
];

function parseConfig(id: string) {
  const m = /(sma|ema)?-?(\d+)-(\d+)$/i.exec(id);
  const fast = m ? Number(m[2]) : 20;
  const slow = m ? Number(m[3]) : 50;
  return { maType: (m?.[1]?.toUpperCase() === 'EMA' ? 'EMA' : 'SMA') as 'SMA' | 'EMA', fast, slow };
}

const sims = new Map<string, SimResult>();
type SimInput = Pick<Backtest, 'strategy_configuration_id' | 'start_date' | 'end_date' | 'initial_capital' | 'commission' | 'slippage'> & { symbol?: string; instrument_id: string };

function simulate(bt: SimInput, riskFree = 0): SimResult {
  const sym = normalizeSymbol(bt.symbol || bt.instrument_id);
  const cfg = parseConfig(bt.strategy_configuration_id);
  const bars = getHistoricalBars(sym);
  const key = JSON.stringify([sym, cfg, bt.start_date, bt.end_date, bt.initial_capital, bt.commission, bt.slippage, riskFree, bars.length, dataSourceOf(sym)]);
  let sim = sims.get(key);
  if (!sim) {
    sim = maCrossoverBacktest(bars, {
      ...cfg, start: bt.start_date?.slice(0, 10), end: bt.end_date?.slice(0, 10),
      capital: bt.initial_capital, commission: bt.commission, slippage: bt.slippage, periodsPerYear: periodsPerYear(sym), riskFree,
    });
    sims.set(key, sim);
  }
  return sim;
}

function buildBacktest(id: string, input: SimInput, createdAt: string): Backtest {
  const sym = normalizeSymbol(input.symbol || input.instrument_id);
  const cfg = parseConfig(input.strategy_configuration_id);
  const sim = simulate(input);
  return {
    ...input, id, symbol: sym, name: `${cfg.maType} Crossover (${cfg.fast}/${cfg.slow})`,
    start_date: sim.metrics.start, end_date: sim.metrics.end,
    execution_timing: 'NEXT_OPEN', position_sizing: 'FULL_CAPITAL', direction: 'LONG_ONLY',
    status: dataSourceOf(sym) === 'live' ? 'COMPLETED' : 'COMPLETED_WITH_WARNINGS',
    final_cash: sim.states.at(-1)!.cash, final_position: sim.states.at(-1)!.position_quantity,
    final_portfolio_value: sim.metrics.final_value, trade_count: sim.metrics.trade_count, portfolio_state_count: sim.states.length,
    created_at: createdAt, completed_at: createdAt,
  };
}

export function storedBacktests(): Backtest[] {
  let saved: Backtest[] = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(BACKTESTS_KEY) || '[]');
    if (Array.isArray(parsed)) saved = parsed;
  } catch { /* unreadable storage: show the examples only */ }
  const now = new Date().toISOString();
  const examples = EXAMPLES.map((e) => buildBacktest(e.id, {
    symbol: e.sym, instrument_id: `inst-${e.sym.toLowerCase()}`, strategy_configuration_id: `ma-sma-${e.fast}-${e.slow}`,
    start_date: e.start, initial_capital: 100_000, commission: 0.001, slippage: 0.0005,
  }, now));
  return [...saved, ...examples];
}

export function runBacktest(payload: BacktestCreatePayload): Backtest {
  const bt = buildBacktest(`bt-${Date.now()}`, {
    symbol: normalizeSymbol(payload.instrument_id), instrument_id: payload.instrument_id,
    strategy_configuration_id: payload.strategy_configuration_id, start_date: payload.start_date, end_date: payload.end_date,
    initial_capital: payload.initial_capital ?? 100_000, commission: payload.commission ?? 0, slippage: payload.slippage ?? 0,
  }, new Date().toISOString());
  const saved = storedBacktests().filter((b) => !EXAMPLES.some((e) => e.id === b.id));
  try {
    localStorage.setItem(BACKTESTS_KEY, JSON.stringify([bt, ...saved].slice(0, 30)));
  } catch { /* storage full or blocked: the result is still returned */ }
  return bt;
}

export const findBacktest = (id: string) => {
  const list = storedBacktests();
  return list.find((b) => b.id === id) || list[0];
};

const load = (id: string, riskFree = 0) => {
  const bt = findBacktest(id);
  return { bt, sim: simulate(bt, riskFree) };
};

export function backtestTrades(id: string): TradeEvent[] {
  const { bt, sim } = load(id);
  return sim.events.map((e, i) => ({ ...e, id: `te-${i + 1}`, backtest_id: id, instrument_id: bt.instrument_id, created_at: bt.created_at }));
}

export function backtestStates(id: string): PortfolioState[] {
  const { bt, sim } = load(id);
  return sim.states.map(({ invested: _invested, ...s }, i) => ({ ...s, id: `ps-${i}`, backtest_id: id, created_at: bt.created_at }));
}

export function backtestCompletedTrades(id: string): CompletedTrade[] {
  const { bt, sim } = load(id);
  return sim.trades.map((t, i) => ({ ...t, id: `ct-${i + 1}`, backtest_id: id, instrument_id: bt.instrument_id, created_at: bt.created_at }));
}

export function backtestPerformance(id: string, riskFree = 0): BacktestPerformanceMetrics {
  const { bt, sim } = load(id, riskFree);
  const m = sim.metrics;
  const ranked = sim.trades.map((t, i) => ({ t, id: `ct-${i + 1}` })).sort((a, b) => b.t.net_pnl - a.t.net_pnl);
  const info = (x?: (typeof ranked)[number]) => x ? {
    trade_id: x.id, net_pnl: x.t.net_pnl, trade_return: x.t.trade_return, entry_timestamp: x.t.entry_timestamp, exit_timestamp: x.t.exit_timestamp,
  } : null;
  return {
    backtest_id: id, symbol: bt.symbol, initial_capital: bt.initial_capital, final_portfolio_value: m.final_value,
    returns: { total_return: m.total_return, annualized_return: m.annualized_return, observation_count: m.observations, elapsed_days: m.elapsed_days },
    risk: {
      volatility: m.daily_volatility, annualized_volatility: m.annualized_volatility, sharpe_ratio: m.sharpe, sortino_ratio: m.sortino,
      risk_free_rate: riskFree, annualization_factor: periodsPerYear(bt.symbol!),
    },
    drawdown: {
      max_drawdown: m.max_drawdown, calmar_ratio: m.calmar,
      max_drawdown_duration_days: Math.max(0, ...backtestDrawdownPeriods(id).periods.map((p) => p.duration_days)),
    },
    trading: {
      trade_count: m.trade_count, win_rate: m.win_rate, average_win: m.average_win, average_loss: m.average_loss,
      profit_factor: m.profit_factor, average_trade_return: sim.trades.length ? mean(sim.trades.map((t) => t.trade_return)) : null,
      best_trade: info(ranked[0]), worst_trade: info(ranked.at(-1)),
    },
    costs_and_exposure: {
      exposure: m.exposure, turnover: m.turnover, total_commission: m.commission, total_slippage_cost: m.slippage,
      total_transaction_costs: m.commission + m.slippage,
    },
  };
}

export function backtestEquity(id: string): BacktestEquityData {
  const { bt, sim } = load(id);
  let peak = bt.initial_capital;
  return {
    backtest_id: id, initial_capital: bt.initial_capital,
    equity_series: sim.states.map((s) => {
      peak = Math.max(peak, s.portfolio_value);
      const dd = s.portfolio_value / peak - 1;
      return {
        timestamp: s.timestamp, portfolio_value: s.portfolio_value, cumulative_return: s.portfolio_value / bt.initial_capital - 1,
        running_peak: peak, drawdown: dd, drawdown_amount: peak - s.portfolio_value, drawdown_percentage: dd,
        cash: s.cash, position_value: s.position_value, position_quantity: s.position_quantity,
      };
    }),
  };
}

export function backtestDrawdownSeries(id: string): BacktestDrawdownSeries {
  const eq = backtestEquity(id);
  return {
    backtest_id: id, symbol: findBacktest(id).symbol, initial_capital: eq.initial_capital,
    drawdown_series: eq.equity_series.map((p) => ({
      timestamp: p.timestamp, portfolio_value: p.portfolio_value, running_peak: p.running_peak,
      drawdown_amount: p.drawdown_amount!, drawdown_percentage: p.drawdown,
    })),
  };
}

export function backtestDrawdownPeriods(id: string): BacktestDrawdownPeriods {
  const pts = backtestDrawdownSeries(id).drawdown_series;
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const periods: DrawdownPeriod[] = [];
  let peakAt = pts[0];
  let trough: (typeof pts)[number] | null = null;
  const close = (end: (typeof pts)[number], recovered: boolean) => {
    periods.push({
      peak_timestamp: peakAt.timestamp, trough_timestamp: trough!.timestamp, recovery_timestamp: recovered ? end.timestamp : null,
      peak_equity: trough!.running_peak, trough_equity: trough!.portfolio_value, drawdown_amount: trough!.drawdown_amount,
      drawdown_percentage: trough!.drawdown_percentage, duration_days: days(peakAt.timestamp, end.timestamp),
      recovery_duration_days: recovered ? days(trough!.timestamp, end.timestamp) : null, status: recovered ? 'RECOVERED' : 'ACTIVE',
    });
  };
  for (const p of pts) {
    if (p.drawdown_percentage < -1e-9) {
      if (!trough || p.drawdown_percentage < trough.drawdown_percentage) trough = p;
    } else {
      if (trough) close(p, true);
      trough = null;
      peakAt = p;
    }
  }
  if (trough) close(pts.at(-1)!, false);
  return { backtest_id: id, symbol: findBacktest(id).symbol, total_periods: periods.length, periods };
}

/** Short deterministic fingerprint so identical settings are recognisable (FNV-1a, not a security hash). */
function fingerprint(value: unknown): string {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(value)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function backtestReport(id: string): BacktestReport {
  const { bt, sim } = load(id);
  const cfg = parseConfig(bt.strategy_configuration_id);
  const sym = bt.symbol!;
  const info = instrumentInfo(sym);
  const perf = backtestPerformance(id);
  const dd = backtestDrawdownPeriods(id);
  const last = backtestDrawdownSeries(id).drawdown_series.at(-1)!;
  const end = sim.states.at(-1)!;
  const provider = dataSourceOf(sym) === 'live' ? 'yahoo_finance' : 'simulated';
  const warnings = qualityWarnings(sym);
  const hash = fingerprint([sym, cfg, bt.start_date, bt.end_date, bt.initial_capital, bt.commission, bt.slippage]);
  return {
    report_version: '2.0', generated_at: new Date().toISOString(), backtest_id: id, configuration_hash: hash, status: bt.status, warnings,
    executive_summary: {
      symbol: sym, instrument_name: info.name, strategy_name: bt.name!, start_date: bt.start_date, end_date: bt.end_date,
      initial_capital: perf.initial_capital, final_portfolio_value: perf.final_portfolio_value,
      total_return: perf.returns.total_return, annualized_return: perf.returns.annualized_return,
      annualized_volatility: perf.risk.annualized_volatility, sharpe_ratio: perf.risk.sharpe_ratio, sortino_ratio: perf.risk.sortino_ratio,
      max_drawdown: perf.drawdown.max_drawdown, trade_count: perf.trading.trade_count, win_rate: perf.trading.win_rate,
    },
    configuration: {
      backtest_id: id, created_at: bt.created_at, completed_at: bt.completed_at, status: bt.status, instrument_id: bt.instrument_id,
      symbol: sym, asset_type: info.asset_type, currency: 'USD', initial_capital: bt.initial_capital,
      start_date: bt.start_date, end_date: bt.end_date, data_frequency: 'DAILY', price_source: 'adjusted',
    },
    strategy: {
      strategy_configuration_id: bt.strategy_configuration_id, strategy_type: 'MOVING_AVERAGE_CROSSOVER', ma_type: cfg.maType,
      fast_window: cfg.fast, slow_window: cfg.slow, price_source: 'adjusted', direction: 'LONG_ONLY',
    },
    signals_summary: {
      total_signals: sim.signals.buy + sim.signals.sell, buy_signals: sim.signals.buy, sell_signals: sim.signals.sell,
      first_signal_timestamp: sim.signals.first, last_signal_timestamp: sim.signals.last,
    },
    market_data: {
      instrument_id: bt.instrument_id, symbol: sym, provider, provider_symbol: info.provider_symbol ?? sym, frequency: 'DAILY',
      price_source: 'adjusted', actual_start: bt.start_date, actual_end: bt.end_date, observation_count: sim.states.length,
      latest_observation_timestamp: end.timestamp, data_quality_status: qualityOf(sym),
    },
    execution_assumptions: {
      execution_model: 'NEXT_OPEN_BAR', position_direction: 'LONG_ONLY', position_sizing: 'FULL_CAPITAL', fractional_quantity_allowed: true,
      initial_capital: bt.initial_capital, forced_close_at_end: true, forced_close_price_source: 'CLOSE',
    },
    cost_assumptions: { commission_rate: bt.commission, slippage_rate: bt.slippage, commission_type: 'PERCENTAGE', slippage_type: 'PERCENTAGE' },
    performance: perf,
    equity_summary: {
      initial_capital: bt.initial_capital, final_portfolio_value: perf.final_portfolio_value, total_return: perf.returns.total_return,
      running_peak: last.running_peak, cumulative_return: perf.returns.total_return, observation_count: sim.states.length,
    },
    drawdown_summary: {
      max_drawdown_percentage: perf.drawdown.max_drawdown ?? 0, current_drawdown_percentage: last.drawdown_percentage,
      current_drawdown_amount: last.drawdown_amount, running_peak: last.running_peak,
      current_status: last.drawdown_percentage < -1e-9 ? 'ACTIVE' : 'RECOVERED', period_count: dd.total_periods,
      active_period_count: dd.periods.filter((p) => p.status === 'ACTIVE').length,
      longest_duration_days: perf.drawdown.max_drawdown_duration_days ?? 0, periods: dd.periods,
    },
    accounting: {
      initial_cash: bt.initial_capital, final_cash: end.cash, final_position_quantity: end.position_quantity, final_position_value: end.position_value,
      final_portfolio_value: end.portfolio_value, realized_pnl: sim.trades.reduce((s, t) => s + t.net_pnl, 0), unrealized_pnl: end.unrealized_pnl,
      total_commission: sim.metrics.commission, total_slippage: sim.metrics.slippage, total_transaction_costs: sim.metrics.commission + sim.metrics.slippage,
    },
    data_quality: {
      overall_status: qualityOf(sym), validation_status: 'VALID', warnings, coverage_ratio: 1, observation_count: sim.states.length,
    },
    methodology: [
      'Signals are read at the daily close and filled at the next trading day’s open, so no future data is used.',
      'Commission and slippage are charged on every buy and sell.',
      'The account is marked to market at every daily close. Prices are adjusted for splits and dividends.',
    ],
    limitations: [
      'Past results do not predict future results.',
      'Trying many settings and keeping the best one overstates how good a strategy is.',
      'Taxes, market impact and trading halts are not modelled.',
    ],
    reproducibility: {
      backtest_id: id, strategy_configuration_id: bt.strategy_configuration_id, instrument_id: bt.instrument_id, symbol: sym, provider,
      data_frequency: 'DAILY', price_source: 'adjusted', start_date: bt.start_date, end_date: bt.end_date, execution_timing: 'NEXT_OPEN',
      position_sizing: 'FULL_CAPITAL', commission: bt.commission, slippage: bt.slippage, initial_capital: bt.initial_capital,
      created_at: bt.created_at, completed_at: bt.completed_at, configuration_hash: hash,
    },
  };
}

// --- Lineage and quotes ----------------------------------------------------

export function dataLineage(symbol: string): DataLineage {
  const sym = normalizeSymbol(symbol);
  const bars = getHistoricalBars(sym);
  const info = instrumentInfo(sym);
  const live = dataSourceOf(sym) === 'live';
  return {
    instrument: { symbol: sym, name: info.name, exchange: info.exchange, asset_type: info.asset_type, currency: 'USD' },
    lineage: {
      provider: live ? 'Yahoo Finance' : 'Simulated sample data',
      retrieval_protocol: live ? 'Yahoo Finance chart API via /api/market' : 'Generated in the browser because live prices were unavailable',
      observation_count: bars.length,
      date_range: { start: dateOf(bars[0]), end: dateOf(bars.at(-1)!) },
      data_quality: live ? 'Rows with missing prices removed' : 'Not real market data',
      adjustments: 'Splits and dividends (adjusted close)',
      last_verified_utc: bars.at(-1)!.retrieved_at ?? new Date().toISOString(),
    },
  };
}

export interface Quote {
  symbol: string; name: string; price: number; change: number; changePct: number; month: number; ytd: number; volume: number;
  date: string; live: boolean; spark: number[];
}

export function quote(symbol: string): Quote {
  const sym = normalizeSymbol(symbol);
  const bars = getHistoricalBars(sym);
  const last = bars.at(-1)!;
  const prev = bars.at(-2) ?? last;
  const month = bars.at(-22) ?? bars[0];
  const year = dateOf(last).slice(0, 4);
  const base = bars.filter((b) => dateOf(b) < `${year}-01-01`).at(-1) ?? bars[0];
  return {
    symbol: sym, name: instrumentInfo(sym).name, price: last.close, change: last.close - prev.close,
    changePct: (last.close / prev.close - 1) * 100, month: (last.close / month.close - 1) * 100, ytd: (last.close / base.close - 1) * 100,
    volume: last.volume, date: dateOf(last), live: dataSourceOf(sym) === 'live', spark: bars.slice(-30).map((b) => b.close),
  };
}

// --- Portfolio headline numbers for the dashboard --------------------------

/** "+1.23%" / "-1.23%" for a value already in percent. */
export const signedPct = (v: number, digits = 2) => `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;

export function portfolioHeadline(portfolioId = '') {
  const p = portfolioAnalytics(portfolioId);
  const values = p.performance_series.map((x) => x.portfolio_value);
  const rets = simpleReturns(values);
  const window = 63;
  const rolling = (fn: (xs: number[]) => number) => {
    const out: number[] = [];
    for (let i = window; i <= rets.length; i += 5) out.push(fn(rets.slice(i - window, i)));
    return out.length > 1 ? out : [0, 0];
  };
  return {
    analytics: p, values, stats: returnStats(rets, 252),
    rollingVolatility: rolling((xs) => std(xs) * Math.sqrt(252) * 100),
    rollingSharpe: rolling((xs) => (std(xs) ? ((mean(xs) * 252 - RISK_FREE_RATE) / (std(xs) * Math.sqrt(252))) : 0)),
  };
}

/** Growth of the first stored portfolio and a benchmark from the same start date, in percent. */
export function performanceVsBenchmark(benchmark: string) {
  const perf = portfolioAnalytics('').performance_series;
  const prices = new Map(getHistoricalBars(benchmark).map((b) => [dateOf(b), adjClose(b)]));
  const common = perf.filter((p) => prices.has(dateOf(p)));
  if (common.length < 2) return [];
  const p0 = common[0].portfolio_value;
  const b0 = prices.get(dateOf(common[0]))!;
  const every = Math.max(1, Math.floor(common.length / 120));
  return common.filter((_, i) => i % every === 0 || i === common.length - 1).map((p) => ({
    date: dateOf(p), portfolio: (p.portfolio_value / p0 - 1) * 100, benchmark: (prices.get(dateOf(p))! / b0 - 1) * 100,
  }));
}
