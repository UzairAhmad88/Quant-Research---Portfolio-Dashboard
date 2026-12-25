/** Client for our own /api/ai function. The Gemini key stays on the server. */
export type Audience = 'beginner' | 'advanced';
export type Metrics = Record<string, unknown>;

export interface NumberCheck { checked: number; matched: number; unmatched: string[] }
interface AiResult<A> { analysis: A; model: string; number_check: NumberCheck }

export interface ReportResult extends AiResult<{
  headline: string; risk_level: string; trend: string; risk: string; versus_market: string;
  strengths: string[]; risks: string[]; watch_next: string[];
}> { asset: { symbol: string; name: string; currency: string }; metrics: Metrics }

export interface HoldingInput { symbol: string; weight: number }

export interface PortfolioResult extends AiResult<{
  headline: string; diversification_score: number; diversification: string; biggest_risk: string; bad_day: string;
  strengths: string[]; questions_to_consider: string[];
}> {
  metrics: Metrics & { holdings: { symbol: string; weight_pct: number; risk_contribution_pct: number; return_period_pct: number; annualized_volatility_pct: number }[] };
}

export interface StrategySpec {
  symbol: string; ma_type: string; fast_window: number; slow_window: number; start_date: string;
  initial_capital: number; commission_pct: number; assumptions: string[];
}

export type StrategyResult =
  | { supported: false; reason: string; spec: StrategySpec; model: string }
  | ({ supported: true; spec: StrategySpec; metrics: Metrics; curve: { date: string; strategy: number; buy_hold: number }[] } & AiResult<{
      headline: string; what_happened: string; why: string; reliability: string; cautions: string[];
    }>);

export type AskResult = AiResult<{ answer: string; answered_from_data: boolean }>;

async function post<T>(body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(65000),
    });
  } catch {
    throw new Error('Could not reach the AI service. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error?.message ?? 'The AI service is unavailable. Please try again.');
  return data as T;
}

export const aiService = {
  status: async (): Promise<{ configured: boolean; model: string } | null> => {
    try {
      const res = await fetch('/api/ai');
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  },
  report: (symbol: string, question: string, audience: Audience) => post<ReportResult>({ action: 'report', symbol, question, audience }),
  portfolio: (holdings: HoldingInput[], audience: Audience) => post<PortfolioResult>({ action: 'portfolio', holdings, audience }),
  strategy: (text: string, audience: Audience) => post<StrategyResult>({ action: 'strategy', text, audience }),
  ask: (subject: { symbol: string } | { holdings: HoldingInput[] }, question: string, history: { q: string; a: string }[], audience: Audience) =>
    post<AskResult>({ action: 'ask', ...subject, question, history, audience }),
};
