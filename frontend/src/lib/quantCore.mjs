/**
 * Pure quantitative calculations shared by the browser app and the serverless AI API.
 * Everything here is deterministic: the language model never does arithmetic.
 *
 * Conventions: returns, volatility, drawdown, weights are FRACTIONS (0.12 = 12%).
 * A bar is { timestamp, open, high, low, close, adjusted_close?, volume }.
 */

export const RISK_FREE_RATE = 0.04;

export const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/** Sample standard deviation (n - 1). */
export function std(xs) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

/** Linear-interpolated quantile, q in [0, 1]. */
export function quantile(xs, q) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function covariance(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const x = a.slice(-n);
  const y = b.slice(-n);
  const mx = mean(x);
  const my = mean(y);
  let s = 0;
  for (let i = 0; i < n; i++) s += (x[i] - mx) * (y[i] - my);
  return s / (n - 1);
}

export function correlation(a, b) {
  const n = Math.min(a.length, b.length);
  const sx = std(a.slice(-n));
  const sy = std(b.slice(-n));
  return sx > 0 && sy > 0 ? covariance(a, b) / (sx * sy) : 0;
}

/** Split- and dividend-adjusted closing price. */
export const adjClose = (bar) => bar.adjusted_close ?? bar.close;

export function simpleReturns(prices) {
  const out = [];
  for (let i = 1; i < prices.length; i++) out.push(prices[i] / prices[i - 1] - 1);
  return out;
}

/** Drawdown (<= 0) at every point of a value series. */
export function drawdownSeries(values) {
  let peak = -Infinity;
  return values.map((v) => {
    peak = Math.max(peak, v);
    return peak > 0 ? v / peak - 1 : 0;
  });
}

export const maxDrawdown = (values) => values.length ? Math.min(...drawdownSeries(values)) : 0;

export function sma(values, window) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    if (i >= window - 1) out[i] = sum / window;
  }
  return out;
}

/** Exponential moving average seeded with the first SMA. */
export function ema(values, window) {
  const out = new Array(values.length).fill(null);
  if (values.length < window) return out;
  const k = 2 / (window + 1);
  let prev = mean(values.slice(0, window));
  out[window - 1] = prev;
  for (let i = window; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Wilder's Relative Strength Index. */
export function rsi(values, window = 14) {
  const out = new Array(values.length).fill(null);
  if (values.length <= window) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= window; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= window;
  loss /= window;
  const toRsi = () => (loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss));
  out[window] = toRsi();
  for (let i = window + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (window - 1) + Math.max(d, 0)) / window;
    loss = (loss * (window - 1) + Math.max(-d, 0)) / window;
    out[i] = toRsi();
  }
  return out;
}

const day = (bar) => bar.timestamp.slice(0, 10);

/** Daily returns of several assets on the dates they all traded. */
export function alignedReturns(barsByAsset) {
  const maps = barsByAsset.map((bars) => new Map(bars.map((b) => [day(b), adjClose(b)])));
  if (!maps.length) return { dates: [], returns: [] };
  const dates = [...maps[0].keys()].filter((d) => maps.every((m) => m.has(d))).sort();
  return {
    dates: dates.slice(1),
    returns: maps.map((m) => simpleReturns(dates.map((d) => m.get(d)))),
  };
}

/** Return / risk statistics for a series of periodic returns. */
export function returnStats(returns, periodsPerYear = 252, riskFree = RISK_FREE_RATE) {
  const wealth = [1];
  for (const r of returns) wealth.push(wealth[wealth.length - 1] * (1 + r));
  const total = wealth[wealth.length - 1] - 1;
  const years = returns.length / periodsPerYear;
  const annualReturn = years > 0 && total > -1 ? (1 + total) ** (1 / years) - 1 : 0;
  const daily = std(returns);
  const annualVol = daily * Math.sqrt(periodsPerYear);
  const rfDaily = riskFree / periodsPerYear;
  const downsideDaily = returns.length
    ? Math.sqrt(returns.reduce((s, r) => s + Math.min(r - rfDaily, 0) ** 2, 0) / returns.length)
    : 0;
  const downside = downsideDaily * Math.sqrt(periodsPerYear);
  const excess = (mean(returns) - rfDaily) * periodsPerYear;
  const mdd = maxDrawdown(wealth);
  return {
    total_return: total,
    annualized_return: annualReturn,
    daily_volatility: daily,
    annualized_volatility: annualVol,
    downside_daily: downsideDaily,
    downside_annualized: downside,
    sharpe: annualVol > 0 ? excess / annualVol : 0,
    sortino: downside > 0 ? excess / downside : 0,
    max_drawdown: mdd,
    calmar: mdd < 0 ? annualReturn / Math.abs(mdd) : 0,
  };
}

/** Historical one-day Value at Risk and Expected Shortfall as positive loss fractions. */
export function tailRisk(returns, confidence = 0.95) {
  const cut = quantile(returns, 1 - confidence);
  const tail = returns.filter((r) => r <= cut);
  return { var: Math.max(-cut, 0), es: Math.max(-mean(tail), 0) };
}

/** Beta, Jensen's alpha, tracking error etc. of an asset against a benchmark. */
export function benchmarkStats(asset, bench, periodsPerYear = 252, riskFree = RISK_FREE_RATE) {
  const n = Math.min(asset.length, bench.length);
  const a = asset.slice(-n);
  const b = bench.slice(-n);
  const v = std(b) ** 2;
  const beta = v > 0 ? covariance(a, b) / v : 0;
  const annA = mean(a) * periodsPerYear;
  const annB = mean(b) * periodsPerYear;
  const active = a.map((x, i) => x - b[i]);
  const te = std(active) * Math.sqrt(periodsPerYear);
  return {
    beta,
    alpha: annA - (riskFree + beta * (annB - riskFree)),
    correlation: correlation(a, b),
    tracking_error: te,
    information_ratio: te > 0 ? (mean(active) * periodsPerYear) / te : 0,
  };
}

const r4 = (x) => Number(x.toFixed(4));
const pct = (x) => Number((x * 100).toFixed(2));

/** Compact, human-readable metric set for one asset. Percentages are already ×100. */
export function assetSnapshot(bars, benchBars, { lookback = 252, periodsPerYear = 252 } = {}) {
  const closes = bars.map(adjClose);
  const last = closes.length - 1;
  const window = closes.slice(-(lookback + 1));
  const rets = simpleReturns(window);
  const s = returnStats(rets, periodsPerYear);
  const tail = tailRisk(rets, 0.95);
  const back = (n) => (last - n >= 0 ? pct(closes[last] / closes[last - n] - 1) : null);
  const s50 = sma(closes, 50)[last];
  const s200 = sma(closes, 200)[last];
  const yearHigh = Math.max(...window);
  const yearLow = Math.min(...window);
  const recentVol = std(simpleReturns(closes.slice(-21))) * Math.sqrt(periodsPerYear);
  const out = {
    as_of: day(bars[last]),
    last_close: Number(bars[last].close.toFixed(2)),
    observations: rets.length,
    return_1m_pct: back(21),
    return_3m_pct: back(63),
    return_6m_pct: back(126),
    return_period_pct: pct(s.total_return),
    annualized_volatility_pct: pct(s.annualized_volatility),
    volatility_last_20d_pct: pct(recentVol),
    max_drawdown_pct: pct(s.max_drawdown),
    current_drawdown_pct: pct(closes[last] / yearHigh - 1),
    above_period_low_pct: pct(closes[last] / yearLow - 1),
    sharpe_ratio: Number(s.sharpe.toFixed(2)),
    sortino_ratio: Number(s.sortino.toFixed(2)),
    var_95_one_day_pct: pct(tail.var),
    expected_shortfall_95_pct: pct(tail.es),
    price_vs_sma50_pct: s50 ? pct(closes[last] / s50 - 1) : null,
    price_vs_sma200_pct: s200 ? pct(closes[last] / s200 - 1) : null,
    rsi_14: Number((rsi(closes, 14)[last] ?? 50).toFixed(1)),
    positive_days_pct: pct(rets.filter((r) => r > 0).length / Math.max(rets.length, 1)),
  };
  if (benchBars) {
    const from = day(bars[Math.max(0, bars.length - lookback - 1)]);
    const { returns } = alignedReturns([
      bars.filter((b) => day(b) >= from),
      benchBars.filter((b) => day(b) >= from),
    ]);
    const b = benchmarkStats(returns[0], returns[1], periodsPerYear);
    out.beta_vs_spy = Number(b.beta.toFixed(2));
    out.correlation_vs_spy = Number(b.correlation.toFixed(2));
    out.spy_return_period_pct = pct(returnStats(returns[1], periodsPerYear).total_return);
  }
  return out;
}

/** Risk decomposition of a daily-rebalanced, fixed-weight portfolio. Weights sum to 1. */
export function portfolioSnapshot(symbols, weights, barsList, benchBars, { lookback = 252 } = {}) {
  const all = alignedReturns([...barsList, benchBars]);
  const rets = all.returns.map((r) => r.slice(-lookback));
  const assets = rets.slice(0, symbols.length);
  const bench = rets[symbols.length];
  const n = bench.length;
  const port = Array.from({ length: n }, (_, t) => assets.reduce((s, r, i) => s + weights[i] * r[t], 0));
  const s = returnStats(port);
  const tail = tailRisk(port, 0.95);
  const b = benchmarkStats(port, bench);
  const portVar = std(port) ** 2;
  const vols = assets.map((r) => std(r) * Math.sqrt(252));
  const holdings = symbols.map((symbol, i) => ({
    symbol,
    weight_pct: pct(weights[i]),
    return_period_pct: pct(returnStats(assets[i]).total_return),
    annualized_volatility_pct: pct(vols[i]),
    risk_contribution_pct: portVar > 0 ? pct((weights[i] * covariance(assets[i], port)) / portVar) : 0,
  }));
  const pairs = [];
  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      pairs.push({ pair: `${symbols[i]}/${symbols[j]}`, correlation: Number(correlation(assets[i], assets[j]).toFixed(2)) });
    }
  }
  pairs.sort((x, y) => y.correlation - x.correlation);
  const hhi = weights.reduce((sum, w) => sum + w * w, 0);
  const weightedVol = vols.reduce((sum, v, i) => sum + v * weights[i], 0);
  return {
    as_of: all.dates[all.dates.length - 1],
    observations: n,
    return_period_pct: pct(s.total_return),
    annualized_volatility_pct: pct(s.annualized_volatility),
    sharpe_ratio: Number(s.sharpe.toFixed(2)),
    max_drawdown_pct: pct(s.max_drawdown),
    var_95_one_day_pct: pct(tail.var),
    expected_shortfall_95_pct: pct(tail.es),
    beta_vs_spy: Number(b.beta.toFixed(2)),
    spy_return_period_pct: pct(returnStats(bench).total_return),
    effective_number_of_holdings: Number((1 / hhi).toFixed(2)),
    largest_weight_pct: pct(Math.max(...weights)),
    average_pairwise_correlation: pairs.length ? Number(mean(pairs.map((p) => p.correlation)).toFixed(2)) : null,
    diversification_benefit_pct: pct(weightedVol - s.annualized_volatility),
    holdings,
    pairwise_correlations: pairs.slice(0, 10),
  };
}

/**
 * Long-only moving-average crossover backtest.
 * The signal is read at the close of day t and filled at the OPEN of day t+1, so there is no
 * look-ahead. Prices are adjusted. Fractional units, full capital, costs charged on each side.
 */
export function maCrossoverBacktest(allBars, opts) {
  const {
    fast, slow, maType = 'SMA', start, end,
    capital = 100000, commission = 0, slippage = 0,
    periodsPerYear = 252, riskFree = 0,
  } = opts;
  const bars = allBars.map((b) => {
    const k = adjClose(b) / b.close;
    return { timestamp: b.timestamp, open: b.open * k, close: b.close * k };
  });
  const closes = bars.map((b) => b.close);
  const avg = maType === 'EMA' ? ema : sma;
  const fastMa = avg(closes, fast);
  const slowMa = avg(closes, slow);
  const inRange = (b) => (!start || day(b) >= start) && (!end || day(b) <= end);
  const first = bars.findIndex(inRange);
  let last = -1;
  bars.forEach((b, i) => { if (inRange(b)) last = i; });
  if (first < 0 || last - first < 2) throw new Error('Not enough price history in the selected period.');

  let cash = capital;
  let qty = 0;
  let entry = null;
  let pending = null;
  let signals = { buy: 0, sell: 0, first: null, last: null };
  const events = [];
  const trades = [];
  const states = [];
  let turnover = 0;
  let commissionPaid = 0;
  let slippagePaid = 0;

  const fill = (side, bar, price, signalTs, reason) => {
    const px = side === 'BUY' ? price * (1 + slippage) : price * (1 - slippage);
    const units = side === 'BUY' ? cash / (px * (1 + commission)) : qty;
    const notional = units * px;
    const fee = notional * commission;
    const slip = units * Math.abs(px - price);
    commissionPaid += fee;
    slippagePaid += slip;
    turnover += notional;
    if (side === 'BUY') {
      cash = 0;
      qty = units;
      entry = { bar, px, units, notional, fee, slip };
    } else {
      cash += notional - fee;
      qty = 0;
      const gross = (px - entry.px) * units;
      const net = gross - fee - entry.fee;
      trades.push({
        entry_timestamp: entry.bar.timestamp, exit_timestamp: bar.timestamp,
        entry_price: entry.px, exit_price: px, quantity: units,
        entry_notional: entry.notional, exit_notional: notional,
        entry_commission: entry.fee, exit_commission: fee,
        entry_slippage: entry.slip, exit_slippage: slip,
        total_cost: entry.fee + fee + entry.slip + slip,
        gross_pnl: gross, net_pnl: net, trade_return: net / (entry.notional + entry.fee),
        duration_days: Math.round((Date.parse(bar.timestamp) - Date.parse(entry.bar.timestamp)) / 86400000),
        exit_reason: reason,
      });
      entry = null;
    }
    events.push({
      side, signal_timestamp: signalTs, execution_timestamp: bar.timestamp, execution_reason: reason,
      execution_price: px, quantity: units, notional_value: notional, commission: fee, slippage: slip, cash_after: cash,
    });
  };

  for (let i = first; i <= last; i++) {
    const bar = bars[i];
    if (pending) {
      fill(pending.side, bar, bar.open, pending.ts, 'SIGNAL');
      pending = null;
    }
    if (fastMa[i] !== null && slowMa[i] !== null && i < last) {
      const bullish = fastMa[i] > slowMa[i];
      if (bullish && qty === 0) pending = { side: 'BUY', ts: bar.timestamp };
      else if (!bullish && qty > 0) pending = { side: 'SELL', ts: bar.timestamp };
      if (pending) {
        signals[pending.side === 'BUY' ? 'buy' : 'sell']++;
        signals.first ??= bar.timestamp;
        signals.last = bar.timestamp;
      }
    }
    const invested = qty > 0;
    if (i === last && qty > 0) fill('SELL', bar, bar.close, bar.timestamp, 'FORCED_END');
    states.push({
      timestamp: bar.timestamp, cash, position_quantity: qty, market_price: bar.close,
      position_value: qty * bar.close, portfolio_value: cash + qty * bar.close,
      unrealized_pnl: entry ? (bar.close - entry.px) * qty : 0, invested,
    });
  }

  const values = states.map((s) => s.portfolio_value);
  const rets = simpleReturns([capital, ...values]).slice(1);
  const stats = returnStats(rets, periodsPerYear, riskFree);
  const total = values[values.length - 1] / capital - 1;
  const days = (Date.parse(states[states.length - 1].timestamp) - Date.parse(states[0].timestamp)) / 86400000;
  const wins = trades.filter((t) => t.net_pnl > 0);
  const losses = trades.filter((t) => t.net_pnl <= 0);
  const lossSum = Math.abs(losses.reduce((s, t) => s + t.net_pnl, 0));
  const annual = days > 0 && total > -1 ? (1 + total) ** (365.25 / days) - 1 : 0;
  const mdd = maxDrawdown([capital, ...values]);
  return {
    states, events, trades, signals,
    metrics: {
      start: day(states[0]), end: day(states[states.length - 1]), observations: states.length, elapsed_days: days,
      final_value: values[values.length - 1],
      total_return: total,
      annualized_return: annual,
      buy_hold_return: closes[last] / bars[first].open - 1,
      daily_volatility: stats.daily_volatility,
      annualized_volatility: stats.annualized_volatility,
      sharpe: stats.sharpe,
      sortino: stats.sortino,
      max_drawdown: mdd,
      calmar: mdd < 0 ? annual / Math.abs(mdd) : null,
      trade_count: trades.length,
      win_rate: trades.length ? wins.length / trades.length : null,
      average_win: wins.length ? mean(wins.map((t) => t.net_pnl)) : null,
      average_loss: losses.length ? mean(losses.map((t) => t.net_pnl)) : null,
      profit_factor: lossSum > 0 ? wins.reduce((s, t) => s + t.net_pnl, 0) / lossSum : null,
      exposure: states.filter((s) => s.invested).length / states.length,
      turnover: turnover / capital,
      commission: commissionPaid,
      slippage: slippagePaid,
    },
  };
}

/** Bootstrap Monte Carlo: resamples the asset's own historical daily returns with a fixed seed. */
export function bootstrapMonteCarlo(returns, { paths = 1000, horizon = 252, capital = 100000, seed = 42, step = 10 } = {}) {
  let s = seed;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const marks = [];
  for (let d = 0; d <= horizon; d += step) marks.push(d);
  if (marks[marks.length - 1] !== horizon) marks.push(horizon);
  const at = marks.map(() => []);
  const drawdowns = [];
  for (let p = 0; p < paths; p++) {
    let v = capital;
    let peak = capital;
    let mdd = 0;
    let m = 0;
    for (let d = 0; d <= horizon; d++) {
      if (d > 0) v *= 1 + returns[Math.floor(rand() * returns.length)];
      peak = Math.max(peak, v);
      mdd = Math.min(mdd, v / peak - 1);
      if (d === marks[m]) at[m++].push(v);
    }
    drawdowns.push(mdd);
  }
  const terminal = at[at.length - 1];
  return {
    curves: marks.map((stepNo, i) => ({
      step: stepNo,
      p5: quantile(at[i], 0.05), p25: quantile(at[i], 0.25), median_p50: quantile(at[i], 0.5),
      p75: quantile(at[i], 0.75), p95: quantile(at[i], 0.95),
    })),
    terminal,
    drawdowns,
  };
}

/** Equal-width histogram. */
export function histogram(values, bins = 10) {
  if (!values.length) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const w = (hi - lo) / bins || 1;
  const counts = new Array(bins).fill(0);
  for (const v of values) counts[Math.min(bins - 1, Math.floor((v - lo) / w))]++;
  return counts.map((count, i) => ({
    bin_start: r4(lo + i * w), bin_end: r4(lo + (i + 1) * w), count, percentage: (count / values.length) * 100,
  }));
}
