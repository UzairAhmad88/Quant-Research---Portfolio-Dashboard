import { api } from './api';
import {
  Backtest,
  BacktestCreatePayload,
  BacktestListResponse,
  TradeEvent,
  PortfolioState,
  CompletedTrade,
  BacktestPerformanceMetrics,
  BacktestEquityData,
  BacktestDrawdownSeries,
  BacktestDrawdownPeriods,
  BacktestReport
} from '../types/backtest';
import {
  backtestCompletedTrades,
  backtestDrawdownPeriods,
  backtestDrawdownSeries,
  backtestEquity,
  backtestPerformance,
  backtestReport,
  backtestStates,
  backtestTrades,
  findBacktest,
  runBacktest,
  storedBacktests,
} from '../lib/analytics';
import { ensureBars } from '../lib/realLifeEngine';

export async function createBacktest(payload: BacktestCreatePayload): Promise<Backtest> {
  try {
    return await api.post<Backtest>('/backtests', payload);
  } catch {}
  await ensureBars(payload.instrument_id);
  return runBacktest(payload);
}

export async function fetchBacktests(instrumentId?: string, limit: number = 50): Promise<BacktestListResponse> {
  try {
    const query = new URLSearchParams();
    if (instrumentId) query.append('instrument_id', instrumentId);
    query.append('limit', limit.toString());
    const res = await api.get<BacktestListResponse>(`/backtests?${query.toString()}`);
    if (res && Array.isArray(res.items) && res.items.length > 0) return res;
  } catch {}

  const items = storedBacktests();
  return {
    items,
    total: items.length,
    limit,
    offset: 0,
  };
}

export async function fetchBacktestById(backtestId: string): Promise<Backtest> {
  try {
    return await api.get<Backtest>(`/backtests/${backtestId}`);
  } catch {}
  return findBacktest(backtestId);
}

export async function fetchBacktestTrades(backtestId: string, limit: number = 500): Promise<TradeEvent[]> {
  try {
    const res = await api.get<TradeEvent[]>(`/backtests/${backtestId}/trades?limit=${limit}`);
    if (Array.isArray(res) && res.length > 0) return res;
  } catch {}
  return backtestTrades(backtestId);
}

export async function fetchBacktestPortfolioStates(backtestId: string, limit: number = 5000): Promise<PortfolioState[]> {
  try {
    const res = await api.get<PortfolioState[]>(`/backtests/${backtestId}/states?limit=${limit}`);
    if (Array.isArray(res) && res.length > 0) return res;
  } catch {}
  return backtestStates(backtestId);
}

export async function fetchBacktestCompletedTrades(backtestId: string, limit: number = 500): Promise<CompletedTrade[]> {
  try {
    const res = await api.get<CompletedTrade[]>(`/backtests/${backtestId}/completed-trades?limit=${limit}`);
    if (Array.isArray(res) && res.length > 0) return res;
  } catch {}
  return backtestCompletedTrades(backtestId);
}

export async function fetchBacktestPerformance(backtestId: string, riskFreeRate: number = 0.0): Promise<BacktestPerformanceMetrics> {
  try {
    return await api.get<BacktestPerformanceMetrics>(`/backtests/${backtestId}/performance?risk_free_rate=${riskFreeRate}`);
  } catch {}
  return backtestPerformance(backtestId, riskFreeRate);
}

export async function fetchBacktestEquity(backtestId: string): Promise<BacktestEquityData> {
  try {
    return await api.get<BacktestEquityData>(`/backtests/${backtestId}/equity`);
  } catch {}
  return backtestEquity(backtestId);
}

export async function fetchBacktestDrawdownSeries(backtestId: string): Promise<BacktestDrawdownSeries> {
  try {
    return await api.get<BacktestDrawdownSeries>(`/backtests/${backtestId}/drawdown`);
  } catch {}
  return backtestDrawdownSeries(backtestId);
}

export async function fetchBacktestDrawdownPeriods(backtestId: string): Promise<BacktestDrawdownPeriods> {
  try {
    return await api.get<BacktestDrawdownPeriods>(`/backtests/${backtestId}/drawdown-periods`);
  } catch {}
  return backtestDrawdownPeriods(backtestId);
}

export async function fetchBacktestReport(backtestId: string): Promise<BacktestReport> {
  try {
    return await api.get<BacktestReport>(`/backtests/${backtestId}/report`);
  } catch {}
  return backtestReport(backtestId);
}

export function getBacktestReportExportUrl(backtestId: string, format: 'json' | 'csv' | 'pdf'): string {
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1';
  return `${apiBase}/backtests/${backtestId}/report/export?format=${format}`;
}
