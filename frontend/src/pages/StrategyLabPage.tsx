import React, { useState, useEffect } from 'react';
import { Sliders, Play, Flame } from 'lucide-react';
import { workstationService, ParameterSweepResult } from '../services/workstationService';
import { signedPct } from '../lib/analytics';

export const StrategyLabPage: React.FC = () => {
  const [symbol, setSymbol] = useState('AAPL');
  const [sweepResult, setSweepResult] = useState<ParameterSweepResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const runSweep = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await workstationService.runParameterSweep(symbol);
      setSweepResult(res);
    } catch {
      setSweepResult(null);
      setError('The calculation failed. Check the inputs and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSweep();
  }, [symbol]);

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
        <div>
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#14532D]" />
            <h1 className="text-2xl font-bold text-[#17211B] tracking-tight">Strategy Parameter Sweep & Robustness Lab</h1>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Backtests many moving average pairs on the same dates to show how sensitive results are to the chosen settings.
          </p>
        </div>
      </div>

      {error && <p role="alert" className="px-3 py-2 text-xs rounded-md bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B]">{error}</p>}

      {/* Control Configuration Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white border border-[#E5E7EB] rounded-lg p-3.5 shadow-sm">
        <div className="sm:col-span-4">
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

        <div className="sm:col-span-5 flex items-center gap-3 pt-4 text-xs text-[#64748B]">
          <span>Fast MA: 10 → 50</span>
          <span>•</span>
          <span>Slow MA: 50 → 200</span>
          <span>•</span>
          <span>{sweepResult?.tested_combinations_count ?? 0} combinations</span>
        </div>

        <div className="sm:col-span-3 flex items-end">
          <button
            onClick={runSweep}
            disabled={loading}
            className="w-full py-1.5 bg-[#14532D] hover:bg-[#166534] text-xs font-semibold text-white rounded-md transition-all shadow-sm flex items-center justify-center gap-1.5"
          >
            <Play className={`w-3.5 h-3.5 fill-current ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Evaluating...' : 'Run Parameter Sweep'}</span>
          </button>
        </div>
      </div>

      {/* Best Performing Robust Configuration */}
      {sweepResult?.best_combination && (
        <div className="bg-[#DCFCE7]/60 border border-[#86EFAC] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#16A34A]/20 text-[#15803D] rounded-lg">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#17211B]">
                Highest Sharpe ratio in this test (SMA {sweepResult.best_combination.fast_window} / {sweepResult.best_combination.slow_window})
              </div>
              <div className="text-[11px] text-[#166534] mt-0.5">
                {sweepResult.methodology} The best past setting often does not stay the best.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono-num">
            <div>
              <div className="text-[10px] text-[#64748B]">Total Return</div>
              <strong className="text-[#15803D]">{signedPct(sweepResult.best_combination.total_return_pct)}</strong>
            </div>
            <div>
              <div className="text-[10px] text-[#64748B]">Sharpe Ratio</div>
              <strong className="text-[#17211B]">{sweepResult.best_combination.sharpe_ratio.toFixed(2)}</strong>
            </div>
            <div>
              <div className="text-[10px] text-[#64748B]">Max Drawdown</div>
              <strong className="text-[#DC2626]">{sweepResult.best_combination.max_drawdown_pct.toFixed(1)}%</strong>
            </div>
            <div>
              <div className="text-[10px] text-[#64748B]">Trades</div>
              <strong className="text-[#17211B]">{sweepResult.best_combination.trade_count}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Parameter Matrix Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm overflow-hidden">
        <h3 className="text-sm font-bold text-[#17211B] tracking-tight pb-3 border-b border-[#E5E7EB]">
          Parameter Optimization Sensitivity Matrix
        </h3>
        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] text-[#64748B] bg-[#F0FDF4] border-b border-[#E5E7EB]">
                <th className="py-2.5 px-2 font-semibold">Fast Window</th>
                <th className="py-2.5 px-2 font-semibold">Slow Window</th>
                <th className="py-2.5 px-2 font-semibold text-right">Total Return</th>
                <th className="py-2.5 px-2 font-semibold text-right">Ann. Volatility</th>
                <th className="py-2.5 px-2 font-semibold text-right">Sharpe Ratio</th>
                <th className="py-2.5 px-2 font-semibold text-right">Max Drawdown</th>
                <th className="py-2.5 px-2 font-semibold text-right">Executed Trades</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-xs font-mono-num">
              {sweepResult?.matrix.map((row, idx) => (
                <tr key={idx} className="hover:bg-[#F8FAF9] transition-colors">
                  <td className="py-2.5 px-2 font-bold text-[#17211B]">SMA ({row.fast_window})</td>
                  <td className="py-2.5 px-2 text-[#64748B]">SMA ({row.slow_window})</td>
                  <td className={`py-2.5 px-2 text-right font-bold ${row.total_return_pct >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                    {signedPct(row.total_return_pct)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#17211B]">{row.annualized_volatility_pct.toFixed(2)}%</td>
                  <td className="py-2.5 px-2 text-right font-bold text-[#14532D]">{row.sharpe_ratio.toFixed(3)}</td>
                  <td className="py-2.5 px-2 text-right text-[#DC2626]">{row.max_drawdown_pct.toFixed(2)}%</td>
                  <td className="py-2.5 px-2 text-right text-[#64748B]">{row.trade_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default StrategyLabPage;
