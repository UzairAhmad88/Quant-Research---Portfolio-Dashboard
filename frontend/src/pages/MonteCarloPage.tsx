import React, { useState, useEffect } from 'react';
import { FlaskConical, Play } from 'lucide-react';
import { workstationService, MonteCarloResult } from '../services/workstationService';
import { signedPct } from '../lib/analytics';

export const MonteCarloPage: React.FC = () => {
  const [symbol, setSymbol] = useState('AAPL');
  const [simCount, setSimCount] = useState(1000);
  const [initialCapital, setInitialCapital] = useState(100000);
  const [mcData, setMcData] = useState<MonteCarloResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const runSimulation = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await workstationService.runMonteCarlo(symbol, simCount, initialCapital);
      setMcData(res);
    } catch {
      setMcData(null);
      setError('The calculation failed. Check the inputs and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSimulation();
  }, [symbol]);

  const curves = mcData?.confidence_curves ?? [];
  const low = Math.min(...curves.map((c) => c.p5));
  const high = Math.max(...curves.map((c) => c.p95));
  const usd = (v: number) => `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
        <div>
          <div className="flex items-center gap-2.5">
            <FlaskConical className="w-5 h-5 text-[#14532D]" />
            <h1 className="text-2xl font-bold text-[#17211B] tracking-tight">Monte Carlo Stress-Testing Lab</h1>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Draws random days from the last three years of real returns to show a range of one-year outcomes.
          </p>
        </div>
      </div>

      {error && <p role="alert" className="px-3 py-2 text-xs rounded-md bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B]">{error}</p>}

      {/* Control Configuration Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white border border-[#E5E7EB] rounded-lg p-3.5 shadow-sm">
        <div className="sm:col-span-3">
          <label className="text-[11px] font-semibold text-[#64748B] block mb-1">Target Instrument</label>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="w-full px-3 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 text-xs text-[#17211B] rounded-md outline-none"
          >
            {['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'GOOGL', 'AMZN'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="text-[11px] font-semibold text-[#64748B] block mb-1">Simulation Runs</label>
          <select
            value={simCount}
            onChange={(e) => setSimCount(Number(e.target.value))}
            className="w-full px-3 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 text-xs text-[#17211B] rounded-md outline-none font-mono-num"
          >
            <option value={500}>500 Paths</option>
            <option value={1000}>1,000 Paths</option>
            <option value={2500}>2,500 Paths</option>
            <option value={5000}>5,000 Paths</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="text-[11px] font-semibold text-[#64748B] block mb-1">Initial Capital ($)</label>
          <input
            type="number"
            value={initialCapital}
            onChange={(e) => setInitialCapital(Number(e.target.value))}
            className="w-full px-3 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 text-xs text-[#17211B] rounded-md outline-none font-mono-num"
          />
        </div>

        <div className="sm:col-span-3 flex items-end">
          <button
            onClick={runSimulation}
            disabled={loading}
            className="w-full py-1.5 bg-[#14532D] hover:bg-[#166534] text-xs font-semibold text-white rounded-md transition-all shadow-sm flex items-center justify-center gap-1.5"
          >
            <Play className={`w-3.5 h-3.5 fill-current ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Simulating...' : 'Run Monte Carlo'}</span>
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      {mcData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm">
            <div className="text-[10px] text-[#64748B]">Median Terminal Equity (p50)</div>
            <div className="text-xl font-bold font-mono-num text-[#17211B] mt-1">
              ${mcData.terminal_value.median.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
            <div className="text-xs font-mono-num text-[#15803D] mt-0.5">
              {signedPct((mcData.terminal_value.median / mcData.initial_capital - 1) * 100, 1)} Return
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm">
            <div className="text-[10px] text-[#64748B]">Worst 5% Outcome (p5)</div>
            <div className="text-xl font-bold font-mono-num text-[#DC2626] mt-1">
              ${mcData.terminal_value.p5_worst_case.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
            <div className="text-xs font-mono-num text-[#DC2626] mt-0.5">
              {signedPct((mcData.terminal_value.p5_worst_case / mcData.initial_capital - 1) * 100, 1)} Return
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm">
            <div className="text-[10px] text-[#64748B]">Best 5% Outcome (p95)</div>
            <div className="text-xl font-bold font-mono-num text-[#15803D] mt-1">
              ${mcData.terminal_value.p95_best_case.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
            <div className="text-xs font-mono-num text-[#15803D] mt-0.5">
              {signedPct((mcData.terminal_value.p95_best_case / mcData.initial_capital - 1) * 100, 1)} Return
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm">
            <div className="text-[10px] text-[#64748B]">Severe Tail Drawdown (p5)</div>
            <div className="text-xl font-bold font-mono-num text-[#D97706] mt-1">
              {(mcData.max_drawdown.p5_severe_drawdown * 100).toFixed(1)}%
            </div>
            <div className="text-xs font-mono-num text-[#64748B] mt-0.5">
              Median DD: {(mcData.max_drawdown.median * 100).toFixed(1)}%
            </div>
          </div>
        </div>
      )}

      {/* Confidence Interval Curves Chart */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm">
        <h3 className="text-sm font-bold text-[#17211B] tracking-tight pb-3 border-b border-[#E5E7EB]">
          Simulated Equity Confidence Interval Trajectories (5th, 50th and 95th percentile)
        </h3>
        {curves.length > 0 && (
          <div className="flex flex-wrap gap-4 pt-3 text-xs text-[#64748B]">
            <span><i className="inline-block w-3 h-0.5 bg-[#16A34A] mr-1 align-middle" />Best 5%: {usd(mcData!.terminal_value.p95_best_case)}</span>
            <span><i className="inline-block w-3 h-0.5 bg-[#14532D] mr-1 align-middle" />Median: {usd(mcData!.terminal_value.median)}</span>
            <span><i className="inline-block w-3 h-0.5 bg-[#DC2626] mr-1 align-middle" />Worst 5%: {usd(mcData!.terminal_value.p5_worst_case)}</span>
            <span>Vertical range {usd(low)} to {usd(high)}, over {mcData!.horizon_periods} trading days</span>
          </div>
        )}
        <div className="h-72 relative pt-4 overflow-hidden">
          <svg viewBox="0 0 760 220" className="w-full h-full select-none" preserveAspectRatio="none">
            {mcData?.confidence_curves && (
              <>
                {/* p95 curve (Green) */}
                <polyline
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth="2"
                  points={mcData.confidence_curves
                    .map((p, i) => {
                      const x = (i / (mcData.confidence_curves.length - 1)) * 720 + 20;
                      const y = 200 - ((p.p95 - low) / (high - low || 1)) * 180;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
                {/* Median p50 curve (Forest Green) */}
                <polyline
                  fill="none"
                  stroke="#14532D"
                  strokeWidth="2.5"
                  points={mcData.confidence_curves
                    .map((p, i) => {
                      const x = (i / (mcData.confidence_curves.length - 1)) * 720 + 20;
                      const y = 200 - ((p.median_p50 - low) / (high - low || 1)) * 180;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
                {/* p5 worst-case curve (Red) */}
                <polyline
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  points={mcData.confidence_curves
                    .map((p, i) => {
                      const x = (i / (mcData.confidence_curves.length - 1)) * 720 + 20;
                      const y = 200 - ((p.p5 - low) / (high - low || 1)) * 180;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
              </>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
};

export default MonteCarloPage;
