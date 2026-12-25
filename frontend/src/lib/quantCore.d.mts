export interface Bar {
  timestamp: string; open: number; high: number; low: number; close: number;
  adjusted_close?: number; volume: number;
}
type Nums = number[];
export const RISK_FREE_RATE: number;
export function mean(xs: Nums): number;
export function std(xs: Nums): number;
export function quantile(xs: Nums, q: number): number;
export function covariance(a: Nums, b: Nums): number;
export function correlation(a: Nums, b: Nums): number;
export function adjClose(bar: Bar): number;
export function simpleReturns(prices: Nums): Nums;
export function drawdownSeries(values: Nums): Nums;
export function maxDrawdown(values: Nums): number;
export function sma(values: Nums, window: number): (number | null)[];
export function ema(values: Nums, window: number): (number | null)[];
export function rsi(values: Nums, window?: number): (number | null)[];
export function alignedReturns(barsByAsset: Bar[][]): { dates: string[]; returns: Nums[] };
export interface ReturnStats {
  total_return: number; annualized_return: number; daily_volatility: number; annualized_volatility: number;
  downside_daily: number; downside_annualized: number; sharpe: number; sortino: number; max_drawdown: number; calmar: number;
}
export function returnStats(returns: Nums, periodsPerYear?: number, riskFree?: number): ReturnStats;
export function tailRisk(returns: Nums, confidence?: number): { var: number; es: number };
export function benchmarkStats(asset: Nums, bench: Nums, periodsPerYear?: number, riskFree?: number): {
  beta: number; alpha: number; correlation: number; tracking_error: number; information_ratio: number;
};
export function assetSnapshot(bars: Bar[], benchBars?: Bar[], opts?: { lookback?: number; periodsPerYear?: number }): Record<string, number | string | null>;
export function portfolioSnapshot(symbols: string[], weights: Nums, barsList: Bar[][], benchBars: Bar[], opts?: { lookback?: number }): any;
export interface BacktestOptions {
  fast: number; slow: number; maType?: 'SMA' | 'EMA'; start?: string; end?: string;
  capital?: number; commission?: number; slippage?: number; periodsPerYear?: number; riskFree?: number;
}
export interface SimTrade {
  entry_timestamp: string; exit_timestamp: string; entry_price: number; exit_price: number; quantity: number;
  entry_notional: number; exit_notional: number; entry_commission: number; exit_commission: number;
  entry_slippage: number; exit_slippage: number; total_cost: number; gross_pnl: number; net_pnl: number;
  trade_return: number; duration_days: number; exit_reason: 'SIGNAL' | 'FORCED_END';
}
export interface SimEvent {
  side: 'BUY' | 'SELL'; signal_timestamp: string; execution_timestamp: string; execution_reason: 'SIGNAL' | 'FORCED_END';
  execution_price: number; quantity: number; notional_value: number; commission: number; slippage: number; cash_after: number;
}
export interface SimState {
  timestamp: string; cash: number; position_quantity: number; market_price: number; position_value: number;
  portfolio_value: number; unrealized_pnl: number; invested: boolean;
}
export interface SimMetrics {
  start: string; end: string; observations: number; elapsed_days: number; final_value: number; total_return: number;
  annualized_return: number; buy_hold_return: number; daily_volatility: number; annualized_volatility: number;
  sharpe: number; sortino: number; max_drawdown: number; calmar: number | null; trade_count: number;
  win_rate: number | null; average_win: number | null; average_loss: number | null; profit_factor: number | null;
  exposure: number; turnover: number; commission: number; slippage: number;
}
export interface SimResult {
  states: SimState[]; events: SimEvent[]; trades: SimTrade[]; metrics: SimMetrics;
  signals: { buy: number; sell: number; first: string | null; last: string | null };
}
export function maCrossoverBacktest(bars: Bar[], opts: BacktestOptions): SimResult;
export function bootstrapMonteCarlo(returns: Nums, opts?: { paths?: number; horizon?: number; capital?: number; seed?: number; step?: number }): {
  curves: { step: number; p5: number; p25: number; median_p50: number; p75: number; p95: number }[];
  terminal: Nums; drawdowns: Nums;
};
export function histogram(values: Nums, bins?: number): { bin_start: number; bin_end: number; count: number; percentage: number }[];
