import { describe, expect, it } from 'vitest';
import { localExport, toCsv } from '../localExport';
import {
  getBacktestExportUrl, getCorrelationExportUrl, getMarketDataExportUrl, getPortfolioExportUrl, getReturnsExportUrl, getStrategyExportUrl, getVolatilityExportUrl,
} from '../exportService';

describe('browser exports', () => {
  it('escapes CSV cells and formulas', () => {
    expect(toCsv([{ a: 'x,"y"', b: '=1+1', c: -2 }])).toBe('a,b,c\r\n"x,""y""",\'=1+1,-2');
  });

  it.each([
    getMarketDataExportUrl({ instrumentId: 'inst-aapl', format: 'csv' }),
    getReturnsExportUrl({ instrumentId: 'inst-aapl', format: 'csv' }),
    getPortfolioExportUrl({ portfolioId: 'x', dataType: 'holdings', format: 'csv' }),
    getCorrelationExportUrl({ dataType: 'matrix', instrumentIds: ['inst-aapl', 'inst-spy'], format: 'csv' }),
    getVolatilityExportUrl({ instrumentId: 'inst-aapl', dataType: 'rolling', format: 'csv' }),
    getStrategyExportUrl({ instrumentId: 'inst-aapl', format: 'csv' }),
    getBacktestExportUrl({ backtestId: 'bt-1', dataType: 'trades', format: 'csv' }),
  ])('creates a table for %s', async (url) => {
    const file = await localExport(url);
    expect(file.filename).toMatch(/\.csv$/);
    expect(file.content.split('\r\n').length).toBeGreaterThan(1);
    expect(file.content).not.toContain('undefined');
  });
});
