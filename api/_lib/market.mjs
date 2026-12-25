/** Real daily price history from Yahoo Finance's public chart endpoint. */
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const RANGES = new Set(['1y', '2y', '5y', '10y']);
const cache = new Map();
const TTL_MS = 10 * 60 * 1000;

export class InputError extends Error {}

export function cleanSymbol(raw) {
  const s = String(raw ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9^][A-Z0-9.^=\-/]{0,11}$/.test(s)) throw new InputError(`"${s.slice(0, 20)}" is not a valid ticker symbol.`);
  return s;
}

export async function fetchBars(symbolRaw, range = '2y') {
  const symbol = cleanSymbol(symbolRaw);
  const span = RANGES.has(range) ? range : '2y';
  const key = `${symbol}:${span}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;

  const yahoo = symbol.replace('/', '-');
  let failure;
  for (const host of HOSTS) {
    try {
      const res = await fetch(
        `https://${host}/v8/finance/chart/${encodeURIComponent(yahoo)}?range=${span}&interval=1d&events=div%2Csplit`,
        { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) },
      );
      if (res.status === 404) throw new InputError(`No market data found for "${symbol}". Check the ticker.`);
      if (!res.ok) throw new Error(`Yahoo Finance responded with HTTP ${res.status}`);
      const result = (await res.json())?.chart?.result?.[0];
      const q = result?.indicators?.quote?.[0];
      if (!result?.timestamp?.length || !q) throw new InputError(`No market data found for "${symbol}". Check the ticker.`);
      const adj = result.indicators.adjclose?.[0]?.adjclose;
      const offset = result.meta.gmtoffset ?? 0;
      const byDay = new Map();
      result.timestamp.forEach((t, i) => {
        if ([q.open[i], q.high[i], q.low[i], q.close[i]].some((v) => v == null || v <= 0)) return;
        const date = new Date((t + offset) * 1000).toISOString().slice(0, 10);
        byDay.set(date, {
          timestamp: `${date}T00:00:00.000Z`,
          open: q.open[i], high: q.high[i], low: q.low[i], close: q.close[i],
          adjusted_close: adj?.[i] ?? q.close[i], volume: q.volume[i] ?? 0,
        });
      });
      const data = {
        symbol,
        name: result.meta.longName || result.meta.shortName || symbol,
        currency: result.meta.currency || 'USD',
        exchange: result.meta.fullExchangeName || '',
        type: result.meta.instrumentType || 'EQUITY',
        bars: [...byDay.values()],
      };
      cache.set(key, { at: Date.now(), data });
      return data;
    } catch (e) {
      if (e instanceof InputError) throw e;
      failure = e;
    }
  }
  throw new Error(`Market data is temporarily unavailable (${failure?.message ?? 'network error'}).`);
}
