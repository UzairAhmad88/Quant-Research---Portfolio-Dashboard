/**
 * Price history store and reference data.
 * Real daily prices come from /api/market (Yahoo Finance). If that fails, a seeded simulation is
 * used so the interface still works, and every screen labels it as simulated.
 */

import { InstrumentItem, OHLCVItem, ReturnAnalysisResponse, PortfolioItem } from './apiClient';
import { GlossaryTerm, ResearchExperiment } from '../services/workstationService';

// ---------------------------------------------------------------------------
// 1. Reference Instruments Master
// ---------------------------------------------------------------------------

export const SEED_INSTRUMENTS: InstrumentItem[] = [
  {
    id: 'inst-tsla',
    symbol: 'TSLA',
    name: 'Tesla, Inc.',
    asset_type: 'EQUITY',
    exchange: 'NASDAQ',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'TSLA',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-aapl',
    symbol: 'AAPL',
    name: 'Apple Inc.',
    asset_type: 'EQUITY',
    exchange: 'NASDAQ',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'AAPL',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-msft',
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    asset_type: 'EQUITY',
    exchange: 'NASDAQ',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'MSFT',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-nvda',
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    asset_type: 'EQUITY',
    exchange: 'NASDAQ',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'NVDA',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-spy',
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF Trust',
    asset_type: 'ETF',
    exchange: 'NYSE Arca',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'SPY',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-qqq',
    symbol: 'QQQ',
    name: 'Invesco QQQ Trust',
    asset_type: 'ETF',
    exchange: 'NASDAQ',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'QQQ',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-googl',
    symbol: 'GOOGL',
    name: 'Alphabet Inc.',
    asset_type: 'EQUITY',
    exchange: 'NASDAQ',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'GOOGL',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-amzn',
    symbol: 'AMZN',
    name: 'Amazon.com, Inc.',
    asset_type: 'EQUITY',
    exchange: 'NASDAQ',
    currency: 'USD',
    country: 'USA',
    provider_symbol: 'AMZN',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'inst-btcusd',
    symbol: 'BTC/USD',
    name: 'Bitcoin / US Dollar',
    asset_type: 'CRYPTO',
    exchange: 'GLOBAL',
    currency: 'USD',
    provider_symbol: 'BTCUSD',
    active: true,
    created_at: '2021-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  },
];

/** 'INST-AAPL', 'aapl' -> 'AAPL'; every spelling of bitcoin -> 'BTC/USD'. */
export function normalizeSymbol(id: string): string {
  const sym = id.toUpperCase().replace('INST-', '').replace('CUSTOM-', '');
  return sym === 'BTCUSD' || sym === 'BTC-USD' ? 'BTC/USD' : sym;
}

const liveNames: Record<string, { name: string; asset_type: string; exchange: string }> = {};

export function instrumentInfo(symbol: string): { name: string; asset_type: string; exchange: string; provider_symbol?: string } {
  const sym = normalizeSymbol(symbol);
  return SEED_INSTRUMENTS.find((i) => i.symbol === sym) ?? liveNames[sym] ?? { name: sym, asset_type: 'EQUITY', exchange: '' };
}

interface AssetProfile {
  basePrice: number;
  currentPrice: number;
  annualDrift: number;
  annualVol: number;
  avgVolume: number;
}

const ASSET_PROFILES: Record<string, AssetProfile> = {
  TSLA: { basePrice: 240, currentPrice: 254.80, annualDrift: 0.16, annualVol: 0.45, avgVolume: 85000000 },
  AAPL: { basePrice: 140, currentPrice: 242.84, annualDrift: 0.18, annualVol: 0.22, avgVolume: 52000000 },
  MSFT: { basePrice: 260, currentPrice: 468.35, annualDrift: 0.20, annualVol: 0.21, avgVolume: 22000000 },
  NVDA: { basePrice: 25, currentPrice: 138.25, annualDrift: 0.65, annualVol: 0.48, avgVolume: 95000000 },
  SPY: { basePrice: 410, currentPrice: 588.42, annualDrift: 0.12, annualVol: 0.14, avgVolume: 65000000 },
  QQQ: { basePrice: 330, currentPrice: 512.18, annualDrift: 0.15, annualVol: 0.19, avgVolume: 42000000 },
  GOOGL: { basePrice: 110, currentPrice: 182.50, annualDrift: 0.17, annualVol: 0.26, avgVolume: 28000000 },
  AMZN: { basePrice: 130, currentPrice: 196.20, annualDrift: 0.15, annualVol: 0.28, avgVolume: 35000000 },
  'BTC/USD': { basePrice: 35000, currentPrice: 92450.0, annualDrift: 0.40, annualVol: 0.58, avgVolume: 1200000000 },
  BTCUSD: { basePrice: 35000, currentPrice: 92450.0, annualDrift: 0.40, annualVol: 0.58, avgVolume: 1200000000 },
};

function getProfile(symbol: string): AssetProfile {
  const sym = normalizeSymbol(symbol);
  return ASSET_PROFILES[sym] || {
    basePrice: 100,
    currentPrice: 150,
    annualDrift: 0.12,
    annualVol: 0.25,
    avgVolume: 10000000,
  };
}

function createSeededRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function stringToSeed(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) + str.charCodeAt(i);
  }
  return Math.abs(hash);
}

// ---------------------------------------------------------------------------
// 2. Price History: live Yahoo Finance data, or clearly labelled simulated data if it is unavailable
// ---------------------------------------------------------------------------

const cachedBars: Record<string, OHLCVItem[]> = {};
const liveSymbols = new Set<string>();
const attempted = new Map<string, Promise<void>>();

export const DEFAULT_SYMBOLS = ['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'GOOGL', 'AMZN', 'TSLA', 'DIA', 'IWM', 'BTC/USD'];

export const dataSourceOf = (symbol: string): 'live' | 'simulated' =>
  liveSymbols.has(normalizeSymbol(symbol)) ? 'live' : 'simulated';

type LiveRow = [string, number, number, number, number, number, number];

/** Load real daily prices from our /api/market function. Never throws: missing symbols stay simulated. */
async function requestBars(symbols: string[]): Promise<void> {
  try {
    const res = await fetch(`/api/market?range=5y&symbols=${encodeURIComponent(symbols.join(','))}`, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) return;
    const body = (await res.json()) as {
      fetched_at: string;
      results: Record<string, { name: string; type: string; exchange: string; rows: LiveRow[] }>;
    };
    for (const [raw, d] of Object.entries(body.results ?? {})) {
      const sym = normalizeSymbol(raw);
      if (d.rows.length < 2) continue;
      liveNames[sym] = { name: d.name, exchange: d.exchange, asset_type: d.type === 'CRYPTOCURRENCY' ? 'CRYPTO' : d.type };
      cachedBars[sym] = d.rows.map(([date, open, high, low, close, adjusted_close, volume]) => ({
        id: `bar-${sym.toLowerCase()}-${date}`,
        instrument_id: `inst-${sym.toLowerCase()}`,
        timestamp: `${date}T00:00:00.000Z`,
        frequency: 'DAILY',
        open, high, low, close, adjusted_close, volume,
        provider: 'yahoo_finance',
        retrieved_at: body.fetched_at,
      }));
      liveSymbols.add(sym);
    }
  } catch {
    // Offline or blocked: the interface shows a "Simulated data" notice.
  }
}

/** Ask the server for these symbols again. */
export function refreshBars(...ids: string[]): Promise<void> {
  ids.map(normalizeSymbol).forEach((s) => attempted.delete(s));
  return ensureBars(...ids);
}

/** Make sure real prices were requested for these symbols before calculating. */
export async function ensureBars(...ids: (string | undefined)[]): Promise<void> {
  const wanted = [...new Set(ids.filter((i): i is string => Boolean(i)).map(normalizeSymbol))];
  const fresh = wanted.filter((s) => !attempted.has(s));
  if (fresh.length) {
    const job = requestBars(fresh);
    fresh.forEach((s) => attempted.set(s, job));
  }
  await Promise.all(wanted.map((s) => attempted.get(s)));
}

export function getHistoricalBars(symbol: string): OHLCVItem[] {
  const sym = normalizeSymbol(symbol);
  if (cachedBars[sym] && cachedBars[sym].length > 0) {
    return cachedBars[sym];
  }

  const profile = getProfile(sym);
  const rng = createSeededRng(stringToSeed(sym + '-quant-seed-2026'));

  const startDate = new Date('2021-01-04T00:00:00Z');
  const endDate = new Date('2026-10-01T00:00:00Z');
  const bars: OHLCVItem[] = [];

  let currentPrice = profile.basePrice;
  const dt = 1 / 252;
  const dailyDrift = (profile.annualDrift - 0.5 * profile.annualVol * profile.annualVol) * dt;
  const dailyVol = profile.annualVol * Math.sqrt(dt);

  const curDate = new Date(startDate);
  let barIndex = 0;

  while (curDate <= endDate) {
    const dayOfWeek = curDate.getUTCDay();
    if (sym.includes('BTC') || (dayOfWeek !== 0 && dayOfWeek !== 6)) {
      const u1 = Math.max(rng(), 1e-7);
      const u2 = rng();
      const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);

      const logReturn = dailyDrift + dailyVol * z;
      const prevClose = currentPrice;
      currentPrice = prevClose * Math.exp(logReturn);

      const intraVol = dailyVol * 0.7;
      const open = prevClose * (1 + (rng() - 0.5) * intraVol * 0.5);
      const high = Math.max(open, currentPrice) * (1 + rng() * intraVol);
      const low = Math.min(open, currentPrice) * (1 - rng() * intraVol);
      const close = currentPrice;
      const adjClose = close * (1.0 - (1300 - barIndex) * 0.00003);
      const volume = Math.round(profile.avgVolume * (0.6 + rng() * 0.8 + Math.abs(z) * 0.3));

      bars.push({
        id: `bar-${sym.toLowerCase()}-${curDate.toISOString().slice(0, 10)}`,
        instrument_id: `inst-${sym.toLowerCase()}`,
        timestamp: curDate.toISOString(),
        frequency: 'DAILY',
        open: Number(open.toFixed(2)),
        high: Number(high.toFixed(2)),
        low: Number(low.toFixed(2)),
        close: Number(close.toFixed(2)),
        adjusted_close: Number(adjClose.toFixed(2)),
        volume,
        provider: 'simulated',
        retrieved_at: new Date().toISOString(),
      });
      barIndex++;
    }
    curDate.setUTCDate(curDate.getUTCDate() + 1);
  }

  if (bars.length > 0) {
    const lastBar = bars[bars.length - 1];
    const scale = profile.currentPrice / lastBar.close;
    bars.forEach((b) => {
      b.open = Number((b.open * scale).toFixed(2));
      b.high = Number((b.high * scale).toFixed(2));
      b.low = Number((b.low * scale).toFixed(2));
      b.close = Number((b.close * scale).toFixed(2));
      b.adjusted_close = Number(((b.adjusted_close || b.close) * scale).toFixed(2));
    });
  }

  cachedBars[sym] = bars;
  return bars;
}

export function filterBarsByDate(bars: OHLCVItem[], startDate?: string, endDate?: string): OHLCVItem[] {
  let filtered = [...bars];
  if (startDate) {
    const s = new Date(startDate).getTime();
    filtered = filtered.filter((b) => new Date(b.timestamp).getTime() >= s);
  }
  if (endDate) {
    const e = new Date(endDate).getTime();
    filtered = filtered.filter((b) => new Date(b.timestamp).getTime() <= e);
  }
  return filtered.length > 0 ? filtered : bars.slice(-252);
}

// ---------------------------------------------------------------------------
// 3. Return Analytics Engine
// ---------------------------------------------------------------------------

export function computeRealLifeReturns(params: {
  instrument_id: string;
  start_date?: string;
  end_date?: string;
  price_source?: string;
  return_type?: string;
  frequency?: string;
}): ReturnAnalysisResponse {
  const sym = normalizeSymbol(params.instrument_id);
  const allBars = getHistoricalBars(sym);
  const bars = filterBarsByDate(allBars, params.start_date, params.end_date);
  const isAdj = (params.price_source || 'adjusted').toLowerCase() === 'adjusted';
  const isLog = (params.return_type || 'simple').toLowerCase() === 'log';

  const prices = bars.map((b) => (isAdj && b.adjusted_close !== undefined ? b.adjusted_close : b.close));
  const series: ReturnAnalysisResponse['series'] = [];

  let cumWealth = 1.0;
  let positivePeriods = 0;
  let negativePeriods = 0;
  let bestPeriod = -Infinity;
  let worstPeriod = Infinity;

  for (let i = 0; i < bars.length; i++) {
    const p = prices[i];
    let simpleRet = 0;
    let logRet = 0;

    if (i > 0) {
      const prevP = prices[i - 1];
      simpleRet = (p - prevP) / prevP;
      logRet = Math.log(p / prevP);
      cumWealth *= 1 + simpleRet;

      if (simpleRet > 0) positivePeriods++;
      else if (simpleRet < 0) negativePeriods++;

      const periodRet = isLog ? logRet : simpleRet;
      if (periodRet > bestPeriod) bestPeriod = periodRet;
      if (periodRet < worstPeriod) worstPeriod = periodRet;
    }

    series.push({
      timestamp: bars[i].timestamp,
      price: p,
      simple_return: Number(simpleRet.toFixed(6)),
      log_return: Number(logRet.toFixed(6)),
      cumulative_return: Number((cumWealth - 1).toFixed(6)),
    });
  }

  const periodReturn = series.length > 0 ? series[series.length - 1].cumulative_return : 0;
  const numYears = Math.max((series.length - 1) / (instrumentInfo(sym).asset_type === 'CRYPTO' ? 365 : 252), 0.05);
  const annualizedReturn = Math.pow(Math.max(1 + periodReturn, 0.001), 1 / numYears) - 1;

  const inst = SEED_INSTRUMENTS.find((i) => i.symbol.toUpperCase() === sym) || {
    id: params.instrument_id,
    symbol: sym,
    name: `${sym} Asset`,
    asset_type: sym.includes('BTC') ? 'CRYPTO' : sym === 'SPY' || sym === 'QQQ' ? 'ETF' : 'EQUITY',
  };

  return {
    instrument_id: inst.id,
    symbol: inst.symbol,
    asset_type: inst.asset_type,
    price_source: isAdj ? 'adjusted' : 'close',
    return_type: isLog ? 'log' : 'simple',
    frequency: params.frequency || 'DAILY',
    quality_status: dataSourceOf(sym) === 'live' ? 'GOOD' : 'SIMULATED',
    summary: {
      period_return: Number(periodReturn.toFixed(4)),
      annualized_return: Number(annualizedReturn.toFixed(4)),
      cumulative_return: Number(periodReturn.toFixed(4)),
      positive_periods: positivePeriods,
      negative_periods: negativePeriods,
      best_period: bestPeriod === -Infinity ? 0 : Number(bestPeriod.toFixed(4)),
      worst_period: worstPeriod === Infinity ? 0 : Number(worstPeriod.toFixed(4)),
      annualization_factor: inst.asset_type === 'CRYPTO' ? 365 : 252,
    },
    series,
  };
}

// ---------------------------------------------------------------------------
// 4. Portfolio Management & Analytics Engine
// ---------------------------------------------------------------------------

const LOCAL_STORAGE_PORTFOLIOS_KEY = 'quant_dashboard_portfolios_v2';

const INITIAL_MODEL_PORTFOLIOS: PortfolioItem[] = [
  {
    id: 'port-1',
    name: 'Institutional Tech Alpha Portfolio',
    description: 'High-conviction quantitative equity portfolio focused on mega-cap AI & software leaders.',
    base_currency: 'USD',
    initial_capital: 1000000,
    is_active: true,
    cash: 150000,
    invested_value: 850000,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
    holdings: [
      {
        id: 'h-1',
        portfolio_id: 'port-1',
        instrument_id: 'inst-nvda',
        symbol: 'NVDA',
        name: 'NVIDIA Corporation',
        asset_type: 'EQUITY',
        quantity: 2500,
        entry_price: 85.00,
        entry_date: '2024-01-15',
        target_weight: 35,
        initial_value: 212500,
        is_active: true,
        created_at: '2024-01-15T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'h-2',
        portfolio_id: 'port-1',
        instrument_id: 'inst-msft',
        symbol: 'MSFT',
        name: 'Microsoft Corporation',
        asset_type: 'EQUITY',
        quantity: 600,
        entry_price: 375.00,
        entry_date: '2024-01-15',
        target_weight: 25,
        initial_value: 225000,
        is_active: true,
        created_at: '2024-01-15T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'h-3',
        portfolio_id: 'port-1',
        instrument_id: 'inst-aapl',
        symbol: 'AAPL',
        name: 'Apple Inc.',
        asset_type: 'EQUITY',
        quantity: 1100,
        entry_price: 185.00,
        entry_date: '2024-01-15',
        target_weight: 20,
        initial_value: 203500,
        is_active: true,
        created_at: '2024-01-15T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'h-4',
        portfolio_id: 'port-1',
        instrument_id: 'inst-tsla',
        symbol: 'TSLA',
        name: 'Tesla, Inc.',
        asset_type: 'EQUITY',
        quantity: 850,
        entry_price: 215.00,
        entry_date: '2024-01-15',
        target_weight: 20,
        initial_value: 182750,
        is_active: true,
        created_at: '2024-01-15T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
    ],
  },
  {
    id: 'port-2',
    name: 'Macro Tactical Asset Allocation',
    description: 'Multi-asset balanced portfolio hedging equity beta with broad index momentum and digital assets.',
    base_currency: 'USD',
    initial_capital: 2500000,
    is_active: true,
    cash: 350000,
    invested_value: 2150000,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
    holdings: [
      {
        id: 'h-21',
        portfolio_id: 'port-2',
        instrument_id: 'inst-spy',
        symbol: 'SPY',
        name: 'SPDR S&P 500 ETF Trust',
        asset_type: 'ETF',
        quantity: 2000,
        entry_price: 490.00,
        entry_date: '2024-01-15',
        target_weight: 40,
        initial_value: 980000,
        is_active: true,
        created_at: '2024-01-15T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'h-22',
        portfolio_id: 'port-2',
        instrument_id: 'inst-qqq',
        symbol: 'QQQ',
        name: 'Invesco QQQ Trust',
        asset_type: 'ETF',
        quantity: 1500,
        entry_price: 420.00,
        entry_date: '2024-01-15',
        target_weight: 30,
        initial_value: 630000,
        is_active: true,
        created_at: '2024-01-15T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'h-23',
        portfolio_id: 'port-2',
        instrument_id: 'inst-btcusd',
        symbol: 'BTC/USD',
        name: 'Bitcoin / US Dollar',
        asset_type: 'CRYPTO',
        quantity: 6.5,
        entry_price: 45000.00,
        entry_date: '2024-01-15',
        target_weight: 15,
        initial_value: 292500,
        is_active: true,
        created_at: '2024-01-15T00:00:00Z',
        updated_at: new Date().toISOString(),
      },
    ],
  },
];

export function getStoredPortfolios(): PortfolioItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PORTFOLIOS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return INITIAL_MODEL_PORTFOLIOS.map((p) => ({
    ...p,
    holdings: p.holdings.map((h) => {
      const entry = getHistoricalBars(h.symbol).find((b) => b.timestamp.slice(0, 10) >= (h.entry_date ?? ''));
      const entry_price = entry ? entry.close : h.entry_price;
      return { ...h, entry_price, initial_value: entry_price * h.quantity };
    }),
  }));
}

export function saveStoredPortfolios(portfolios: PortfolioItem[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_PORTFOLIOS_KEY, JSON.stringify(portfolios));
  } catch {}
}

// ---------------------------------------------------------------------------
// 14. Glossary & Learning Library
// ---------------------------------------------------------------------------

export const QUANT_GLOSSARY: GlossaryTerm[] = [
  {
    term: 'Sharpe Ratio',
    category: 'Risk-Adjusted Performance',
    definition: 'Measures the excess return per unit of total risk (standard deviation) above the risk-free rate.',
    formula: 'Sharpe = \\frac{\\mathbb{E}[R_p - R_f]}{\\sigma_p}',
    variables: [
      { symbol: 'R_p', name: 'Portfolio Return', unit: 'Percentage / Decimal' },
      { symbol: 'R_f', name: 'Risk-Free Rate', unit: 'Percentage / Decimal' },
      { symbol: '\\sigma_p', name: 'Portfolio Volatility', unit: 'Standard Deviation' },
    ],
    example: 'A strategy returning 15% with 10% volatility against a 4.25% risk-free rate yields a Sharpe of 1.075.',
    interpretation: 'Sharpe > 1.0 is good, > 2.0 is very good, > 3.0 is elite institutional tier.',
    limitations: 'Assumes normal return distributions; penalizes upside volatility equally with downside risk.',
  },
  {
    term: 'Sortino Ratio',
    category: 'Downside Risk',
    definition: 'Modifies the Sharpe ratio by only penalizing negative return volatility (downside semi-deviation).',
    formula: 'Sortino = \\frac{\\mathbb{E}[R_p - R_f]}{\\sigma_{down}}',
    variables: [
      { symbol: 'R_p', name: 'Portfolio Return', unit: 'Percentage' },
      { symbol: '\\sigma_{down}', name: 'Downside Deviation', unit: 'Standard Deviation of Losses' },
    ],
    example: 'For asymmetric momentum strategies, Sortino often significantly exceeds Sharpe.',
    interpretation: 'Higher Sortino values indicate superior risk-adjusted return without penalizing large upside jumps.',
    limitations: 'Requires sufficient sample size of negative observations to estimate downside variance robustly.',
  },
  {
    term: 'Value at Risk (VaR)',
    category: 'Risk Measurement',
    definition: 'Quantifies the maximum expected monetary loss over a specific time horizon at a given confidence level.',
    formula: 'VaR_\\alpha = -\\inf \\{ l \\in \\mathbb{R} : P(L > l) \\le 1 - \\alpha \\}',
    variables: [
      { symbol: '\\alpha', name: 'Confidence Level', unit: 'e.g. 95% or 99%' },
      { symbol: 'L', name: 'Loss Distribution', unit: 'Dollars or %' },
    ],
    example: 'A 95% 1-Day VaR of $25,000 means there is a 5% chance of losing more than $25,000 on any given day.',
    interpretation: 'Core Basel regulatory and risk budgeting benchmark.',
    limitations: 'Does not capture tail loss magnitude beyond the VaR threshold (subadditivity violation).',
  },
  {
    term: 'Expected Shortfall (CVaR)',
    category: 'Tail Risk',
    definition: 'Measures the average loss occurring in the worst (1 - alpha)% tail of the return distribution.',
    formula: 'ES_\\alpha = \\mathbb{E}[L \\mid L > VaR_\\alpha]',
    variables: [
      { symbol: 'ES', name: 'Expected Shortfall', unit: 'Dollars or %' },
      { symbol: 'VaR', name: 'Value at Risk Cutoff', unit: 'Dollars or %' },
    ],
    example: 'If 95% VaR is 2.5%, Expected Shortfall might be 3.8% describing the average loss on crisis days.',
    interpretation: 'Coherent risk measure providing accurate tail-risk capital requirements.',
    limitations: 'Computationally heavier and sensitive to extreme outlier estimates.',
  },
  {
    term: 'Maximum Drawdown (MDD)',
    category: 'Capital Preservation',
    definition: 'The maximum observed peak-to-trough percentage decline before a new peak is achieved.',
    formula: 'MDD = \\max_{t \\in [0,T]} \\left( \\frac{P_{peak}(t) - P(t)}{P_{peak}(t)} \\right)',
    variables: [
      { symbol: 'P_{peak}', name: 'Historical High Water Mark', unit: 'Dollars' },
      { symbol: 'P(t)', name: 'Portfolio Value at time t', unit: 'Dollars' },
    ],
    example: 'A portfolio dropping from $1,200,000 to $900,000 has experienced a 25% Maximum Drawdown.',
    interpretation: 'Essential metric for understanding investor pain tolerance and margin safety.',
    limitations: 'Single-event metric highly sensitive to exact start/end evaluation periods.',
  },
  {
    term: 'Beta (\\beta)',
    category: 'Systematic Risk',
    definition: 'Measures the sensitivity of an asset or portfolio returns relative to market benchmark returns.',
    formula: '\\beta = \\frac{\\text{Cov}(R_i, R_m)}{\\text{Var}(R_m)}',
    variables: [
      { symbol: 'R_i', name: 'Asset Return', unit: 'Percentage' },
      { symbol: 'R_m', name: 'Market Benchmark Return', unit: 'Percentage' },
    ],
    example: 'A beta of 1.4 means the asset is expected to move 1.4% for every 1.0% market index move.',
    interpretation: '\\beta = 1.0 is market risk, \\beta > 1.0 is aggressive/cyclical, \\beta < 1.0 is defensive.',
    limitations: 'Linear model assuming constant correlation across market regimes.',
  },
];

// ---------------------------------------------------------------------------
// 15. Research Experiments Engine
// ---------------------------------------------------------------------------

const LOCAL_STORAGE_EXPERIMENTS_KEY = 'quant_dashboard_experiments_v1';

const INITIAL_EXPERIMENTS: ResearchExperiment[] = [];

export function getStoredExperiments(): ResearchExperiment[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_EXPERIMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return INITIAL_EXPERIMENTS;
}

export function saveStoredExperiment(exp: Partial<ResearchExperiment>): ResearchExperiment {
  const current = getStoredExperiments();
  const fullExp: ResearchExperiment = {
    id: exp.id || `exp-${Date.now()}`,
    name: exp.name || 'Untitled Quantitative Experiment',
    hypothesis: exp.hypothesis || 'Hypothesis testing on alpha signal.',
    dataset_identifier: exp.dataset_identifier || 'MARKET-DATA-DAILY',
    strategy_name: exp.strategy_name || 'Generic Quantitative Strategy',
    parameters: exp.parameters || {},
    metrics: exp.metrics || {},
    fingerprint: `exp-${Date.now().toString(36)}`,
    status: exp.status || 'IN_PROGRESS',
    notes: exp.notes || '',
    created_at: new Date().toISOString(),
  };

  const updated = [fullExp, ...current];
  try {
    localStorage.setItem(LOCAL_STORAGE_EXPERIMENTS_KEY, JSON.stringify(updated));
  } catch {}
  return fullExp;
}

