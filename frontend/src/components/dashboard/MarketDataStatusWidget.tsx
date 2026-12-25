import React, { useState } from 'react';
import { ArrowRight, Database, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DEFAULT_SYMBOLS, dataSourceOf, getHistoricalBars } from '../../lib/realLifeEngine';

export interface MarketDataStatusWidgetProps {
  activeSymbol?: string;
  onDataSync?: () => Promise<unknown> | void;
}

export const MarketDataStatusWidget: React.FC<MarketDataStatusWidgetProps> = ({ activeSymbol = 'AAPL', onDataSync }) => {
  const [busy, setBusy] = useState(false);
  const live = DEFAULT_SYMBOLS.filter((s) => dataSourceOf(s) === 'live').length;
  const bars = getHistoricalBars(activeSymbol);
  const total = DEFAULT_SYMBOLS.reduce((n, s) => n + getHistoricalBars(s).length, 0);
  const allLive = live === DEFAULT_SYMBOLS.length;

  const sync = async () => {
    setBusy(true);
    await onDataSync?.();
    setBusy(false);
  };

  const rows = [
    ['Source', live ? 'Yahoo Finance (daily)' : 'Simulated sample'],
    ['Symbols with real prices', `${live} of ${DEFAULT_SYMBOLS.length}`],
    [`Latest ${activeSymbol} close`, bars[bars.length - 1].timestamp.slice(0, 10)],
    [`${activeSymbol} history`, `${bars.length.toLocaleString()} days`],
    ['Daily prices loaded', total.toLocaleString()],
  ];

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[10px] p-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
      <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[#14532D]" />
          <h3 className="text-sm font-bold text-[#17211B] tracking-tight">Market Data Status</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={sync}
            disabled={busy}
            className="flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-[#F0FDF4] border border-[#CBD5E1] text-[#64748B] hover:text-[#14532D] text-[11px] rounded"
          >
            <RefreshCw className={`w-3 h-3 text-[#14532D] ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Loading' : 'Refresh'}
          </button>
          <Link to="/market-data" className="text-xs text-[#14532D] flex items-center gap-1 font-semibold">
            View All <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
      <dl className="pt-2 space-y-2 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-[#64748B]">{label}</dt>
            <dd className={`font-mono-num font-semibold ${label === 'Source' && !allLive ? 'text-[#92400E]' : 'text-[#17211B]'}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
