import React, { useState, useEffect } from 'react';
import { FileText, Fingerprint, ShieldCheck, Database } from 'lucide-react';
import { workstationService, ResearchExperiment, DataLineage } from '../services/workstationService';
import { backtestReport, signedPct } from '../lib/analytics';

export const ResearchPage: React.FC = () => {
  const [experiments, setExperiments] = useState<ResearchExperiment[]>([]);
  const [activeLineage, setActiveLineage] = useState<DataLineage | null>(null);
  const [isLineageOpen, setIsLineageOpen] = useState(false);

  // Worked examples: the questions are fixed, the results are calculated from current prices.
  const examples = () =>
    [
      { id: 'EXP-1', bt: 'bt-1', name: 'AAPL crossover', hypothesis: 'Does a 20/50 day moving average rule on AAPL give a better risk-adjusted return than cash?' },
      { id: 'EXP-2', bt: 'bt-2', name: 'SPY trend filter', hypothesis: 'Does a 50/200 day rule on SPY reduce the largest fall in value?' },
    ].map(({ id, bt, name, hypothesis }): ResearchExperiment => {
      const r = backtestReport(bt);
      const s = r.executive_summary;
      return {
        id, name, hypothesis, dataset_identifier: `${s.symbol} daily, ${s.start_date} to ${s.end_date}`, strategy_name: s.strategy_name,
        parameters: { fast: r.strategy.fast_window, slow: r.strategy.slow_window, commission: r.cost_assumptions.commission_rate },
        metrics: { total_return_pct: s.total_return * 100, sharpe: s.sharpe_ratio ?? 0, max_dd_pct: (s.max_drawdown ?? 0) * 100 },
        fingerprint: r.configuration_hash, status: 'COMPLETED', notes: '', created_at: r.generated_at,
      };
    });

  const inspectLineage = async (symbol: string) => {
    setActiveLineage(await workstationService.getDataLineage(symbol));
    setIsLineageOpen(true);
  };

  useEffect(() => {
    workstationService.getExperiments().then((saved) => setExperiments([...saved, ...examples()]));
  }, []);

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
        <div>
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#14532D]" />
            <h1 className="text-2xl font-bold text-[#17211B] tracking-tight">Research Notebook & Experiment Tracker</h1>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Track reproducible research hypotheses, experiment fingerprints, data provenance, and analytical conclusions.
          </p>
        </div>

        <button
          onClick={() => inspectLineage('AAPL')}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#F0FDF4] border border-[#CBD5E1] hover:border-[#14532D] text-xs font-semibold text-[#14532D] rounded-lg transition-all shadow-sm"
        >
          <Database className="w-3.5 h-3.5 text-[#14532D]" />
          <span>Inspect Data Lineage</span>
        </button>
      </div>

      {/* Experiment Tracker Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm overflow-hidden">
        <h3 className="text-sm font-bold text-[#17211B] tracking-tight pb-3 border-b border-[#E5E7EB]">
          Tracked Quantitative Experiments
        </h3>
        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] text-[#64748B] bg-[#F0FDF4] border-b border-[#E5E7EB]">
                <th className="py-2.5 px-2 font-semibold">Experiment ID</th>
                <th className="py-2.5 px-2 font-semibold">Hypothesis & Objective</th>
                <th className="py-2.5 px-2 font-semibold">Dataset</th>
                <th className="py-2.5 px-2 font-semibold">Strategy</th>
                <th className="py-2.5 px-2 font-semibold text-right">Return</th>
                <th className="py-2.5 px-2 font-semibold text-right">Sharpe</th>
                <th className="py-2.5 px-2 font-semibold text-right">Fingerprint</th>
                <th className="py-2.5 px-2 font-semibold text-right">Lineage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-xs font-mono-num">
              {experiments.map((exp) => (
                <tr key={exp.id} className="hover:bg-[#F8FAF9] transition-colors">
                  <td className="py-3 px-2 font-bold text-[#14532D]">{exp.id}</td>
                  <td className="py-3 px-2 text-[#17211B] font-sans max-w-xs">{exp.hypothesis}</td>
                  <td className="py-3 px-2 text-[#64748B]">{exp.dataset_identifier}</td>
                  <td className="py-3 px-2 text-[#17211B] font-sans font-medium">{exp.strategy_name}</td>
                  <td className="py-3 px-2 text-right font-bold text-[#17211B]">{signedPct(exp.metrics.total_return_pct ?? 0)}</td>
                  <td className="py-3 px-2 text-right font-bold text-[#17211B]">{(exp.metrics.sharpe ?? 0).toFixed(2)}</td>
                  <td className="py-3 px-2 text-right">
                    <span className="px-2 py-0.5 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-[10px] text-[#64748B]">
                      {exp.fingerprint}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-right">
                    <button
                      onClick={() => inspectLineage(exp.dataset_identifier.split(/[ -]/)[0])}
                      className="p-1 hover:bg-[#F0FDF4] text-[#14532D] rounded"
                      title="View Data Lineage"
                    >
                      <Fingerprint className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Lineage Modal */}
      {isLineageOpen && activeLineage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#CBD5E1] rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#15803D]" />
                <h3 className="text-base font-bold text-[#17211B]">Data Lineage & Provenance</h3>
              </div>
              <button onClick={() => setIsLineageOpen(false)} className="text-xs text-[#64748B] hover:text-[#17211B]">
                Close ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-[#F8FAF9] rounded-md border border-[#E5E7EB] space-y-1">
                <div className="text-[10px] text-[#64748B]">Source Provider</div>
                <div className="font-semibold text-[#17211B]">{activeLineage.lineage.provider}</div>
              </div>
              <div className="p-3 bg-[#F8FAF9] rounded-md border border-[#E5E7EB] space-y-1">
                <div className="text-[10px] text-[#64748B]">Adjustments & Corporate Actions</div>
                <div className="font-semibold text-[#15803D]">{activeLineage.lineage.adjustments}</div>
              </div>
              <div className="p-3 bg-[#F8FAF9] rounded-md border border-[#E5E7EB] space-y-1">
                <div className="text-[10px] text-[#64748B]">Date Range & Bars</div>
                <div className="font-semibold text-[#17211B] font-mono-num">
                  {activeLineage.lineage.date_range.start} → {activeLineage.lineage.date_range.end} ({activeLineage.lineage.observation_count} bars)
                </div>
              </div>
              <div className="p-3 bg-[#F8FAF9] rounded-md border border-[#E5E7EB] space-y-1">
                <div className="text-[10px] text-[#64748B]">Quality Verification</div>
                <div className="font-semibold text-[#15803D]">{activeLineage.lineage.data_quality}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResearchPage;
