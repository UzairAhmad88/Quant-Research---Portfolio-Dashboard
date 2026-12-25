/** Builds CSV/JSON downloads in the browser when no backend is deployed. */
import * as A from '../lib/analytics';
import { computeRealLifeReturns, ensureBars, filterBarsByDate, getHistoricalBars, normalizeSymbol } from '../lib/realLifeEngine';
import type { MultiVolatilityResponse, SingleVolatilityResponse } from '../lib/apiClient';

type Row = Record<string, unknown>;

/** Nested objects become dotted columns. Text that a spreadsheet would run as a formula is neutralised. */
export function toCsv(rows: object[]): string {
  const flat = (o: object, prefix = ''): Row =>
    Object.entries(o).reduce<Row>((acc, [k, v]) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) return { ...acc, ...flat(v, `${prefix}${k}.`) };
      return { ...acc, [prefix + k]: Array.isArray(v) ? v.join('; ') : v };
    }, {});
  const data = rows.map((r) => flat(r));
  const columns = [...new Set(data.flatMap(Object.keys))];
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(','), ...data.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n');
}

/** `url` is one of the export addresses built in exportService. */
export async function localExport(url: string): Promise<{ filename: string; content: string; type: string }> {
  const { pathname, searchParams: q } = new URL(url, 'http://local');
  const [area, second] = pathname.replace('/api/v1/', '').split('/');
  const get = (k: string) => q.get(k) ?? undefined;
  const kind = get('data_type');
  const id = get('instrument_id') ?? 'AAPL';
  const dates = { start_date: get('start_date'), end_date: get('end_date') };
  const num = (k: string) => (get(k) ? Number(get(k)) : undefined);
  await ensureBars(get('instrument_id'), get('instrument_a'), get('instrument_b'), ...q.getAll('instrument_ids'));

  let full: object;
  let rows: object[];
  let name = `${area}-${kind ?? 'data'}`;
  if (area === 'market-data') {
    rows = filterBarsByDate(getHistoricalBars(id), dates.start_date, dates.end_date).map(
      ({ timestamp, open, high, low, close, adjusted_close, volume, provider }) => ({ date: timestamp.slice(0, 10), open, high, low, close, adjusted_close, volume, provider })
    );
    full = { symbol: normalizeSymbol(id), rows };
    name = `prices-${normalizeSymbol(id)}`;
  } else if (area === 'returns') {
    const r = computeRealLifeReturns({ instrument_id: id, ...dates, return_type: get('return_type'), price_source: get('price_source') } as Parameters<typeof computeRealLifeReturns>[0]);
    full = r;
    rows = r.series;
  } else if (area === 'portfolios') {
    const p = A.portfolioAnalytics(second);
    full = p;
    rows = kind === 'summary' ? [p.summary] : kind === 'performance' ? p.performance_series : p.holdings;
  } else if (area === 'correlation') {
    if (kind === 'rolling') {
      const r = A.rollingCorrelation({ instrument_a: get('instrument_a')!, instrument_b: get('instrument_b')!, window: num('window'), ...dates });
      full = r;
      rows = r.series;
    } else {
      const c = A.correlationMatrix({ instrument_ids: q.getAll('instrument_ids'), ...dates, return_type: get('return_type') });
      full = c;
      rows = kind === 'pairwise' ? c.pairwise : c.matrix.map((r, i) => ({ symbol: c.instruments[i], ...Object.fromEntries(r.map((v, j) => [c.instruments[j], v])) }));
    }
  } else if (area === 'volatility') {
    const v = A.volatility({ instrument_id: id, rolling_window: num('rolling_window'), annualized: get('annualized') !== 'false', ...dates }) as SingleVolatilityResponse | MultiVolatilityResponse;
    full = v;
    rows = 'summary' in v ? (kind === 'summary' ? [v.summary] : v.rolling_series) : v.instruments;
  } else if (area === 'strategies' || area === 'signals') {
    const s = A.movingAverageStrategy({ instrument_id: id, fast_window: num('fast_window'), slow_window: num('slow_window'), ma_type: get('ma_type'), ...dates });
    full = s;
    rows = area === 'signals' ? s.crossovers : s.series;
  } else {
    const report = A.backtestReport(second);
    const table: Record<string, () => object[]> = {
      trades: () => A.backtestCompletedTrades(second), equity: () => A.backtestEquity(second).equity_series,
      drawdown: () => A.backtestDrawdownSeries(second).drawdown_series, states: () => A.backtestStates(second),
    };
    rows = kind && table[kind] ? table[kind]() : [report.executive_summary];
    full = kind && table[kind] ? rows : report;
  }
  const json = get('format') === 'json';
  return {
    filename: `${name.replace(/[^\w-]/g, '-')}.${json ? 'json' : 'csv'}`,
    content: json ? JSON.stringify(full, null, 2) : toCsv(rows),
    type: json ? 'application/json' : 'text/csv',
  };
}
