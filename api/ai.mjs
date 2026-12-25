import { fetchBars, cleanSymbol, InputError } from './_lib/market.mjs';
import { generateJson, isConfigured, primaryModel, AiError } from './_lib/gemini.mjs';
import { checkNumbers } from './_lib/grounding.mjs';
import * as P from './_lib/prompts.mjs';
import { assetSnapshot, portfolioSnapshot, maCrossoverBacktest } from '../frontend/src/lib/quantCore.mjs';

const pct = (x) => (x == null ? null : Number((x * 100).toFixed(2)));
const round2 = (x) => (x == null ? null : Number(x.toFixed(2)));

/** Trim, cap and de-tag free text so it cannot close the <user_text> block. */
function cleanText(value, max, field) {
  const s = String(value ?? '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > max) throw new InputError(`${field} is too long (maximum ${max} characters).`);
  return s;
}

async function assetContext(symbolRaw) {
  const symbol = cleanSymbol(symbolRaw);
  const [asset, spy] = await Promise.all([fetchBars(symbol, '2y'), fetchBars('SPY', '2y')]);
  if (asset.bars.length < 60) throw new InputError(`${symbol} has too little price history to analyse (needs 60 trading days).`);
  const metrics = assetSnapshot(asset.bars, spy.bars, { periodsPerYear: asset.type === 'CRYPTOCURRENCY' ? 365 : 252 });
  return { asset, metrics };
}

async function portfolioContext(holdings) {
  if (!Array.isArray(holdings) || holdings.length < 2 || holdings.length > 10) {
    throw new InputError('Enter between 2 and 10 holdings.');
  }
  const merged = new Map();
  for (const h of holdings) {
    const symbol = cleanSymbol(h?.symbol);
    const weight = Number(h?.weight);
    if (!Number.isFinite(weight) || weight <= 0) throw new InputError(`The weight for ${symbol} must be greater than 0.`);
    merged.set(symbol, (merged.get(symbol) || 0) + weight);
  }
  if (merged.size < 2) throw new InputError('Enter at least two different symbols.');
  const symbols = [...merged.keys()];
  const sum = [...merged.values()].reduce((a, b) => a + b, 0);
  const weights = [...merged.values()].map((w) => w / sum);
  const [spy, ...assets] = await Promise.all([fetchBars('SPY', '2y'), ...symbols.map((s) => fetchBars(s, '2y'))]);
  const metrics = portfolioSnapshot(symbols, weights, assets.map((a) => a.bars), spy.bars);
  if (metrics.observations < 60) throw new InputError('These holdings share too little price history (needs 60 common trading days).');
  return metrics;
}

const actions = {
  async report(body) {
    const question = cleanText(body.question, 300, 'Your question');
    const { asset, metrics } = await assetContext(body.symbol);
    const { data, model } = await generateJson({
      system: `${P.BASE_SYSTEM}\n\n${P.audienceRule(body.audience)}`,
      input: P.reportPrompt(asset, metrics, question),
      schema: P.reportSchema,
    });
    return {
      asset: { symbol: asset.symbol, name: asset.name, currency: asset.currency },
      metrics, analysis: data, model, number_check: checkNumbers(data, metrics),
    };
  },

  async portfolio(body) {
    const metrics = await portfolioContext(body.holdings);
    const { data, model } = await generateJson({
      system: `${P.BASE_SYSTEM}\n\n${P.audienceRule(body.audience)}`,
      input: P.portfolioPrompt(metrics),
      schema: P.portfolioSchema,
    });
    const { diversification_score: score, ...prose } = data;
    data.diversification_score = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
    return { metrics, analysis: data, model, number_check: checkNumbers(prose, metrics) };
  },

  async strategy(body) {
    const text = cleanText(body.text, 500, 'Your idea');
    if (text.length < 5) throw new InputError('Describe your trading idea in a sentence.');
    const parsed = await generateJson({
      system: P.BASE_SYSTEM,
      input: P.strategyPrompt(text, new Date().toISOString().slice(0, 10)),
      schema: P.strategySchema,
    });
    const spec = parsed.data;
    if (!spec.supported) return { spec, supported: false, reason: spec.reason, model: parsed.model };

    // The model proposes; the server validates before anything runs.
    spec.symbol = cleanSymbol(spec.symbol);
    if (!(Number.isInteger(spec.fast_window) && Number.isInteger(spec.slow_window)
      && spec.fast_window >= 2 && spec.slow_window <= 400 && spec.fast_window < spec.slow_window)) {
      throw new InputError('The averages must be whole days between 2 and 400, with the fast one shorter than the slow one.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(spec.start_date) || Number.isNaN(Date.parse(spec.start_date))) {
      throw new InputError('The start date could not be understood. Try "since January 2022".');
    }
    if (!(spec.initial_capital >= 100 && spec.initial_capital <= 1e9)) throw new InputError('Starting capital must be between $100 and $1 billion.');
    if (!(spec.commission_pct >= 0 && spec.commission_pct <= 5)) throw new InputError('Commission must be between 0% and 5%.');

    const asset = await fetchBars(spec.symbol, '10y');
    let result;
    try {
      result = maCrossoverBacktest(asset.bars, {
        fast: spec.fast_window, slow: spec.slow_window, maType: spec.ma_type, start: spec.start_date,
        capital: spec.initial_capital, commission: spec.commission_pct / 100,
        periodsPerYear: asset.type === 'CRYPTOCURRENCY' ? 365 : 252,
      });
    } catch (e) {
      throw new InputError(e.message);
    }
    const m = result.metrics;
    const metrics = {
      period_start: m.start, period_end: m.end, trading_days: m.observations,
      final_value: round2(m.final_value),
      total_return_pct: pct(m.total_return),
      buy_and_hold_return_pct: pct(m.buy_hold_return),
      annualized_return_pct: pct(m.annualized_return),
      annualized_volatility_pct: pct(m.annualized_volatility),
      sharpe_ratio: round2(m.sharpe),
      max_drawdown_pct: pct(m.max_drawdown),
      trade_count: m.trade_count,
      win_rate_pct: pct(m.win_rate),
      time_invested_pct: pct(m.exposure),
      total_costs: round2(m.commission),
    };
    const verdict = await generateJson({
      system: `${P.BASE_SYSTEM}\n\n${P.audienceRule(body.audience)}`,
      input: P.verdictPrompt(spec, metrics),
      schema: P.verdictSchema,
    });
    const base = result.states[0].market_price;
    const stride = Math.max(1, Math.ceil(result.states.length / 200));
    const curve = result.states
      .filter((_, i) => i % stride === 0 || i === result.states.length - 1)
      .map((s) => ({
        date: s.timestamp.slice(0, 10),
        strategy: round2(s.portfolio_value),
        buy_hold: round2((s.market_price / base) * spec.initial_capital),
      }));
    return {
      supported: true, spec, metrics, curve, analysis: verdict.data, model: verdict.model,
      number_check: checkNumbers(verdict.data, { metrics, spec }),
    };
  },

  async ask(body) {
    const question = cleanText(body.question, 300, 'Your question');
    if (question.length < 3) throw new InputError('Type a question first.');
    const history = (Array.isArray(body.history) ? body.history : []).slice(-4)
      .map((h) => ({ q: cleanText(h?.q, 300, 'Question'), a: cleanText(String(h?.a ?? '').slice(0, 1200), 1200, 'Answer') }));
    // Figures are recomputed here, never trusted from the browser.
    const metrics = body.holdings ? await portfolioContext(body.holdings) : (await assetContext(body.symbol)).metrics;
    const { data, model } = await generateJson({
      system: `${P.BASE_SYSTEM}\n\n${P.audienceRule(body.audience)}`,
      input: P.askPrompt(metrics, question, history),
      schema: P.askSchema,
    });
    return { analysis: data, model, number_check: checkNumbers(data, { metrics, question }) };
  },
};

// Per-instance limiter: protects the free quota from accidental loops.
const hits = new Map();
function limited(request) {
  const ip = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 10) return true;
  hits.set(ip, [...recent, now]);
  if (hits.size > 5000) hits.clear();
  return false;
}

const fail = (message, code, status) => Response.json({ error: { message, code } }, { status, headers: { 'Cache-Control': 'no-store' } });

/** GET /api/ai -> whether the AI is ready (never exposes the key). */
export function GET() {
  return Response.json({ configured: isConfigured(), model: primaryModel() }, { headers: { 'Cache-Control': 'no-store' } });
}

/** POST /api/ai { action: 'report' | 'portfolio' | 'strategy' | 'ask', ... } */
export async function POST(request) {
  const raw = await request.text();
  if (raw.length > 20000) return fail('Request is too large.', 'BAD_INPUT', 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail('Request must be JSON.', 'BAD_INPUT', 400);
  }
  const action = Object.hasOwn(actions, body?.action ?? '') ? actions[body.action] : null;
  if (!action) return fail('Unknown action.', 'BAD_INPUT', 400);
  if (limited(request)) return fail('Too many requests. Please wait a minute.', 'RATE_LIMITED', 429);
  try {
    return Response.json(await action(body), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof InputError) return fail(e.message, 'BAD_INPUT', 400);
    if (e instanceof AiError) return fail(e.message, e.code, e.status);
    console.error('ai', body.action, e);
    return fail(/Market data/.test(e.message) ? e.message : 'Something went wrong. Please try again.', 'SERVER_ERROR', 502);
  }
}
