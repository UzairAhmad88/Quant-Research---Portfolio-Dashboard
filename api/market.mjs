import { fetchBars, InputError } from './_lib/market.mjs';

/** GET /api/market?symbols=AAPL,SPY&range=5y  ->  real daily bars as compact arrays. */
export async function GET(request) {
  const url = new URL(request.url, 'http://localhost');
  const symbols = [...new Set((url.searchParams.get('symbols') || '').split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 12);
  if (!symbols.length) return Response.json({ error: 'Provide ?symbols=AAPL,MSFT' }, { status: 400 });
  const range = url.searchParams.get('range') || '5y';

  const results = {};
  const errors = {};
  await Promise.all(symbols.map(async (s) => {
    try {
      const d = await fetchBars(s, range);
      const p = (x) => Number(x.toPrecision(7));
      results[d.symbol] = {
        name: d.name, currency: d.currency, exchange: d.exchange, type: d.type,
        rows: d.bars.map((b) => [b.timestamp.slice(0, 10), p(b.open), p(b.high), p(b.low), p(b.close), p(b.adjusted_close), b.volume]),
      };
    } catch (e) {
      errors[s.slice(0, 20)] = e.message;
      if (!(e instanceof InputError)) console.error('market', s, e.message);
    }
  }));
  const ok = Object.keys(results).length > 0;
  return Response.json(
    { source: 'Yahoo Finance', fetched_at: new Date().toISOString(), results, errors },
    {
      status: ok ? 200 : 502,
      headers: { 'Cache-Control': ok && !Object.keys(errors).length ? 'public, s-maxage=900, stale-while-revalidate=3600' : 'no-store' },
    },
  );
}
