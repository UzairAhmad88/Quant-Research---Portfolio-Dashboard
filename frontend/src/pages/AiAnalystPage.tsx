import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  aiService, type Audience, type HoldingInput, type Metrics, type NumberCheck, type PortfolioResult, type ReportResult, type StrategyResult,
} from '../services/aiService';

const INPUT = 'w-full px-3 py-2 bg-[#F8FAF9] border border-[#CBD5E1] focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 text-sm text-[#17211B] rounded-md outline-none';
const BUTTON = 'inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#14532D] hover:bg-[#166534] disabled:opacity-60 text-sm font-semibold text-white rounded-md';
const CARD = 'bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm';
const CHIP = 'px-2.5 py-1 text-xs text-[#14532D] bg-[#F0FDF4] border border-[#DCFCE7] hover:border-[#14532D] rounded-full text-left';

const LABELS: Record<string, string> = {
  as_of: 'Latest price date', last_close: 'Last close', return_period_pct: '1 year return', annualized_volatility_pct: 'Annualized volatility',
  max_drawdown_pct: 'Largest fall', sharpe_ratio: 'Sharpe ratio', var_95_one_day_pct: '1-day VaR (95%)', beta_vs_spy: 'Beta vs SPY',
  spy_return_period_pct: 'SPY 1 year return', rsi_14: 'RSI (14)', effective_number_of_holdings: 'Effective holdings',
  average_pairwise_correlation: 'Average correlation', total_return_pct: 'Strategy return', buy_and_hold_return_pct: 'Buy and hold return',
  trade_count: 'Trades', win_rate_pct: 'Winning trades', time_invested_pct: 'Time invested', final_value: 'Final value',
};

const show = (key: string, v: unknown) =>
  v === null || v === undefined ? 'n/a'
    : key.endsWith('_pct') ? `${v}%`
      : key === 'final_value' ? `$${Number(v).toLocaleString('en-US')}`
        : String(v);

const MetricGrid: React.FC<{ metrics: Metrics; keys: string[] }> = ({ metrics, keys }) => (
  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
    {keys.map((k) => (
      <div key={k} className="p-2.5 bg-[#F8FAF9] border border-[#E5E7EB] rounded-md">
        <dt className="text-[11px] text-[#64748B]">{LABELS[k] ?? k}</dt>
        <dd className="text-sm font-bold font-mono-num text-[#17211B]">{show(k, metrics[k])}</dd>
      </div>
    ))}
  </dl>
);

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <h4 className="text-xs font-bold text-[#14532D] mb-1">{title}</h4>
    <div className="text-sm leading-relaxed text-[#334155]">{children}</div>
  </div>
);

const Bullets: React.FC<{ items: string[] }> = ({ items }) => (
  <ul className="list-disc pl-5 space-y-1">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
);

const Footer: React.FC<{ model: string; check: NumberCheck }> = ({ model, check }) => (
  <div className="pt-3 border-t border-[#E5E7EB] text-xs text-[#64748B] space-y-1">
    {check.unmatched.length === 0 ? (
      <p className="flex items-center gap-1.5 text-[#166534]">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        Number check passed: {check.checked === 0 ? 'no figures needed checking.' : `all ${check.checked} figures match the calculated data.`}
      </p>
    ) : (
      <p className="flex items-center gap-1.5 text-[#92400E]">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {check.unmatched.length} figure(s) were not found in the calculated data: {check.unmatched.join(', ')}. Treat them with care.
      </p>
    )}
    <p>Written by {model}. The figures are calculated by this app, not by the AI. For education only, not investment advice.</p>
  </div>
);

/** Shared request state: one place for loading, error and result. */
function useAsk<T>() {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const run = async (request: () => Promise<T>) => {
    setLoading(true);
    setError('');
    setData(null);
    try {
      setData(await request());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };
  return { data, error, loading, run };
}

const Status: React.FC<{ loading: boolean; error: string; text: string }> = ({ loading, error, text }) => (
  <>
    {loading && <p role="status" className={`${CARD} text-sm text-[#64748B] flex items-center gap-2`}><Loader2 className="w-4 h-4 animate-spin" />{text}</p>}
    {error && <p role="alert" className="px-3 py-2 text-sm rounded-md bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B]">{error}</p>}
  </>
);

const FollowUp: React.FC<{ subject: { symbol: string } | { holdings: HoldingInput[] }; audience: Audience }> = ({ subject, audience }) => {
  const [question, setQuestion] = useState('');
  const [log, setLog] = useState<{ q: string; a: string; check: NumberCheck }[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const r = await aiService.ask(subject, question, log.map(({ q, a }) => ({ q, a })), audience);
      setLog([...log, { q: question, a: r.analysis.answer, check: r.number_check }]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3`}>
      <h3 className="text-sm font-bold text-[#17211B]">Ask a follow-up question</h3>
      {log.map((m, i) => (
        <div key={i} className="text-sm space-y-1">
          <p className="font-semibold text-[#17211B]">{m.q}</p>
          <p className="text-[#334155] leading-relaxed">{m.a}</p>
          {m.check.unmatched.length > 0 && <p className="text-xs text-[#92400E]">Not found in the data: {m.check.unmatched.join(', ')}</p>}
        </div>
      ))}
      <form onSubmit={submit} className="flex gap-2">
        <input aria-label="Follow-up question" className={INPUT} maxLength={300} required minLength={3} value={question}
          onChange={(e) => setQuestion(e.target.value)} placeholder="Example: what does the beta tell me?" />
        <button className={BUTTON} disabled={loading}>{loading ? 'Thinking' : 'Ask'}</button>
      </form>
      {error && <p role="alert" className="text-sm text-[#991B1B]">{error}</p>}
    </div>
  );
};

const ReportTab: React.FC<{ audience: Audience }> = ({ audience }) => {
  const [symbol, setSymbol] = useState('AAPL');
  const [question, setQuestion] = useState('');
  const { data, error, loading, run } = useAsk<ReportResult>();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => aiService.report(symbol, question, audience));
  };
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className={`${CARD} grid sm:grid-cols-12 gap-3 items-end`}>
        <label className="sm:col-span-3 text-xs font-semibold text-[#64748B]">Stock, fund or crypto symbol
          <input className={`${INPUT} mt-1 uppercase`} required maxLength={12} value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="AAPL" />
        </label>
        <label className="sm:col-span-6 text-xs font-semibold text-[#64748B]">Anything you want it to focus on? (optional)
          <input className={`${INPUT} mt-1`} maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Example: how risky was the last year?" />
        </label>
        <button className={`${BUTTON} sm:col-span-3`} disabled={loading}><Sparkles className="w-4 h-4" />Write report</button>
      </form>
      <Status loading={loading} error={error} text="Loading prices, calculating risk and writing the report…" />
      {data && (
        <>
          <article className={`${CARD} space-y-4`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs text-[#64748B]">{data.asset.name} ({data.asset.symbol})</p>
                <h3 className="text-lg font-bold text-[#17211B]">{data.analysis.headline}</h3>
              </div>
              <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-[#FEF3C7] text-[#92400E]">Risk: {data.analysis.risk_level}</span>
            </div>
            <MetricGrid metrics={data.metrics} keys={['last_close', 'return_period_pct', 'annualized_volatility_pct', 'max_drawdown_pct', 'sharpe_ratio', 'var_95_one_day_pct', 'beta_vs_spy', 'spy_return_period_pct']} />
            <Section title="Trend">{data.analysis.trend}</Section>
            <Section title="Risk">{data.analysis.risk}</Section>
            <Section title="Compared with the market">{data.analysis.versus_market}</Section>
            <div className="grid md:grid-cols-3 gap-4">
              <Section title="Strengths"><Bullets items={data.analysis.strengths} /></Section>
              <Section title="Risks"><Bullets items={data.analysis.risks} /></Section>
              <Section title="What to watch"><Bullets items={data.analysis.watch_next} /></Section>
            </div>
            <Footer model={data.model} check={data.number_check} />
          </article>
          <FollowUp key={data.asset.symbol} subject={{ symbol: data.asset.symbol }} audience={audience} />
        </>
      )}
    </div>
  );
};

const PortfolioTab: React.FC<{ audience: Audience }> = ({ audience }) => {
  const [rows, setRows] = useState([{ symbol: 'AAPL', weight: '40' }, { symbol: 'NVDA', weight: '35' }, { symbol: 'SPY', weight: '25' }]);
  const { data, error, loading, run } = useAsk<PortfolioResult>();
  const [sent, setSent] = useState<HoldingInput[]>([]);
  const update = (i: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((s, r) => s + (Number(r.weight) || 0), 0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const holdings = rows.map((r) => ({ symbol: r.symbol, weight: Number(r.weight) }));
    setSent(holdings);
    run(() => aiService.portfolio(holdings, audience));
  };
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className={`${CARD} space-y-2`}>
        {rows.map((r, i) => (
          <div key={i} className="flex gap-2 max-w-md">
            <input aria-label={`Symbol ${i + 1}`} className={`${INPUT} uppercase`} required maxLength={12} value={r.symbol} onChange={(e) => update(i, { symbol: e.target.value })} placeholder="Symbol" />
            <input aria-label={`Weight ${i + 1}`} className={INPUT} required type="number" min="0.01" step="any" value={r.weight} onChange={(e) => update(i, { weight: e.target.value })} placeholder="Weight" />
            <button type="button" aria-label={`Remove holding ${i + 1}`} disabled={rows.length <= 2} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="p-2 text-[#64748B] hover:text-[#DC2626] disabled:opacity-30">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button type="button" disabled={rows.length >= 10} onClick={() => setRows([...rows, { symbol: '', weight: '10' }])} className="inline-flex items-center gap-1 text-sm font-semibold text-[#14532D] disabled:opacity-40"><Plus className="w-4 h-4" />Add holding</button>
          <span className="text-xs text-[#64748B]">Weights total {total.toFixed(0)}. They are scaled to 100% automatically.</span>
          <button className={`${BUTTON} ml-auto`} disabled={loading}><Sparkles className="w-4 h-4" />Review portfolio</button>
        </div>
      </form>
      <Status loading={loading} error={error} text="Measuring how the holdings move together…" />
      {data && (
        <>
          <article className={`${CARD} space-y-4`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="text-lg font-bold text-[#17211B]">{data.analysis.headline}</h3>
              <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-[#DCFCE7] text-[#14532D]">AI diversification score: {data.analysis.diversification_score}/100</span>
            </div>
            <MetricGrid metrics={data.metrics} keys={['return_period_pct', 'annualized_volatility_pct', 'max_drawdown_pct', 'sharpe_ratio', 'var_95_one_day_pct', 'beta_vs_spy', 'effective_number_of_holdings', 'average_pairwise_correlation']} />
            <div>
              <h4 className="text-xs font-bold text-[#14532D] mb-2">Share of money vs share of risk</h4>
              <div className="space-y-2">
                {data.metrics.holdings.map((h) => (
                  <div key={h.symbol} className="grid grid-cols-[4.5rem_1fr_9rem] items-center gap-2 text-xs font-mono-num">
                    <span className="font-bold">{h.symbol}</span>
                    <span className="space-y-1">
                      <span className="block h-2 rounded bg-[#86EFAC]" style={{ width: `${Math.min(100, h.weight_pct)}%` }} />
                      <span className="block h-2 rounded bg-[#D97706]" style={{ width: `${Math.min(100, Math.max(0, h.risk_contribution_pct))}%` }} />
                    </span>
                    <span className="text-[#64748B]">{h.weight_pct}% / {h.risk_contribution_pct}%</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-[#64748B] mt-2">Green is the share of money, orange is the share of risk.</p>
            </div>
            <Section title="Diversification">{data.analysis.diversification}</Section>
            <Section title="Biggest risk">{data.analysis.biggest_risk}</Section>
            <Section title="What a bad day looks like">{data.analysis.bad_day}</Section>
            <div className="grid md:grid-cols-2 gap-4">
              <Section title="Strengths"><Bullets items={data.analysis.strengths} /></Section>
              <Section title="Questions to consider"><Bullets items={data.analysis.questions_to_consider} /></Section>
            </div>
            <Footer model={data.model} check={data.number_check} />
          </article>
          <FollowUp key={JSON.stringify(sent)} subject={{ holdings: sent }} audience={audience} />
        </>
      )}
    </div>
  );
};

const CurveChart: React.FC<{ curve: { date: string; strategy: number; buy_hold: number }[] }> = ({ curve }) => {
  const values = curve.flatMap((c) => [c.strategy, c.buy_hold]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = (key: 'strategy' | 'buy_hold') =>
    curve.map((c, i) => `${((i / (curve.length - 1 || 1)) * 700).toFixed(1)},${(190 - ((c[key] - min) / (max - min || 1)) * 180).toFixed(1)}`).join(' ');
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  return (
    <figure>
      <figcaption className="flex flex-wrap gap-4 text-xs text-[#64748B] mb-2">
        <span><i className="inline-block w-3 h-0.5 bg-[#14532D] mr-1 align-middle" />Strategy {usd(curve[curve.length - 1].strategy)}</span>
        <span><i className="inline-block w-3 h-0.5 bg-[#D97706] mr-1 align-middle" />Buy and hold {usd(curve[curve.length - 1].buy_hold)}</span>
        <span>Range {usd(min)} to {usd(max)}</span>
      </figcaption>
      <svg viewBox="0 0 700 200" preserveAspectRatio="none" className="w-full h-52 border-b border-l border-[#E5E7EB]" role="img" aria-label="Account value over time: strategy and buy and hold">
        <polyline fill="none" stroke="#D97706" strokeWidth="2" vectorEffect="non-scaling-stroke" points={points('buy_hold')} />
        <polyline fill="none" stroke="#14532D" strokeWidth="2" vectorEffect="non-scaling-stroke" points={points('strategy')} />
      </svg>
      <div className="flex justify-between text-xs text-[#64748B] font-mono-num pt-1"><span>{curve[0].date}</span><span>{curve[curve.length - 1].date}</span></div>
    </figure>
  );
};

const IDEAS = [
  'Buy Apple when its 20 day average goes above the 50 day average, since 2022',
  'Golden cross on the S&P 500 for the last 8 years with $10,000',
  'Fast exponential crossover on Bitcoin since January 2023, 0.2% fees',
];

const StrategyTab: React.FC<{ audience: Audience }> = ({ audience }) => {
  const [text, setText] = useState(IDEAS[0]);
  const { data, error, loading, run } = useAsk<StrategyResult>();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => aiService.strategy(text, audience));
  };
  const spec = data?.spec;
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className={`${CARD} space-y-3`}>
        <label className="block text-xs font-semibold text-[#64748B]">Describe a moving average idea in your own words
          <textarea className={`${INPUT} mt-1`} rows={3} required minLength={5} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">{IDEAS.map((idea) => <button key={idea} type="button" className={CHIP} onClick={() => setText(idea)}>{idea}</button>)}</div>
        <button className={BUTTON} disabled={loading}><Sparkles className="w-4 h-4" />Build and test</button>
      </form>
      <Status loading={loading} error={error} text="Reading your idea, running the backtest and explaining the result…" />
      {data && !data.supported && (
        <div className={`${CARD} text-sm text-[#334155]`}>
          <h3 className="font-bold text-[#17211B] mb-1">This idea cannot be tested here</h3>
          <p>{data.reason}</p>
        </div>
      )}
      {data?.supported && spec && (
        <article className={`${CARD} space-y-4`}>
          <h3 className="text-lg font-bold text-[#17211B]">{data.analysis.headline}</h3>
          <Section title="How the AI understood your idea">
            {spec.symbol}: buy when the {spec.fast_window}-day {spec.ma_type} is above the {spec.slow_window}-day {spec.ma_type}, otherwise hold cash.
            From {String(data.metrics.period_start)}, ${spec.initial_capital.toLocaleString('en-US')}, {spec.commission_pct}% fee per trade side.
            {spec.assumptions.length > 0 && <div className="mt-1 text-xs text-[#64748B]">Assumed: {spec.assumptions.join('; ')}</div>}
          </Section>
          <MetricGrid metrics={data.metrics} keys={['total_return_pct', 'buy_and_hold_return_pct', 'max_drawdown_pct', 'sharpe_ratio', 'trade_count', 'win_rate_pct', 'time_invested_pct', 'final_value']} />
          <CurveChart curve={data.curve} />
          <Section title="What happened">{data.analysis.what_happened}</Section>
          <Section title="Why it may have happened">{data.analysis.why}</Section>
          <Section title={`Strength of evidence: ${data.analysis.reliability}`}><Bullets items={data.analysis.cautions} /></Section>
          <Footer model={data.model} check={data.number_check} />
        </article>
      )}
    </div>
  );
};

const TABS = [
  { id: 'report', label: 'Research report' },
  { id: 'portfolio', label: 'Portfolio review' },
  { id: 'strategy', label: 'Strategy builder' },
] as const;

export const AiAnalystPage: React.FC = () => {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('report');
  const [audience, setAudience] = useState<Audience>('beginner');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    aiService.status().then((s) => {
      if (!s) setNotice('The AI service cannot be reached right now.');
      else if (!s.configured) setNotice('The AI service is not set up yet: the site owner must add a GEMINI_API_KEY on the server.');
    });
  }, []);

  const toggle = (active: boolean) => `px-3 py-1.5 text-sm font-semibold rounded-md ${active ? 'bg-[#14532D] text-white' : 'text-[#64748B] hover:bg-[#F0FDF4]'}`;

  return (
    <div className="space-y-4 max-w-[1100px] mx-auto pb-8">
      <div>
        <h1 className="text-2xl font-bold text-[#17211B] tracking-tight flex items-center gap-2"><Sparkles className="w-5 h-5 text-[#14532D]" />AI Analyst</h1>
        <p className="text-sm text-[#64748B] mt-1">The app calculates the figures from real prices. Google Gemini explains what they mean, and each number it writes is checked.</p>
      </div>
      {notice && <p role="status" className="px-3 py-2 text-sm rounded-md bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E]">{notice}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="AI tools" className="flex flex-wrap gap-1">
          {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={toggle(tab === t.id)} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>
        <label className="text-xs text-[#64748B] flex items-center gap-2">Explain for
          <select className="px-2 py-1.5 border border-[#CBD5E1] rounded-md bg-white text-sm text-[#17211B]" value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
            <option value="beginner">a beginner</option>
            <option value="advanced">a finance student</option>
          </select>
        </label>
      </div>
      {/* Tabs stay mounted so switching does not throw away a result. */}
      <div hidden={tab !== 'report'}><ReportTab audience={audience} /></div>
      <div hidden={tab !== 'portfolio'}><PortfolioTab audience={audience} /></div>
      <div hidden={tab !== 'strategy'}><StrategyTab audience={audience} /></div>
    </div>
  );
};

export default AiAnalystPage;
