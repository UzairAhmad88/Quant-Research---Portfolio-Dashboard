import React, { useState } from 'react';
import { Plus, Star, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMarketStream } from '../hooks/useMarketStream';
import { signedPct } from '../lib/analytics';

const WATCHLISTS: Record<string, string[]> = {
  Mixed: ['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'GOOGL', 'AMZN', 'TSLA'],
  'Large companies': ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'TSLA'],
  'Funds & crypto': ['SPY', 'QQQ', 'DIA', 'IWM', 'BTC/USD'],
};

export const LiveMarketPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeWatchlist, setActiveWatchlist] = useState('Mixed');
  const [customSymbols, setCustomSymbols] = useState(WATCHLISTS.Mixed);
  const [newSymbolInput, setNewSymbolInput] = useState('');

  const { quotes, lastUpdate, loading } = useMarketStream(customSymbols);

  const handleAddSymbol = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = newSymbolInput.trim().toUpperCase();
    if (sym && !customSymbols.includes(sym)) {
      setCustomSymbols([...customSymbols, sym]);
      setNewSymbolInput('');
    }
  };

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#17211B] tracking-tight">Market Monitor</h1>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Latest daily prices from Yahoo Finance, refreshed every minute. Quotes can be delayed.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono-num">
          <span className="text-[#64748B]">{loading ? 'Updating…' : <>Updated <strong className="text-[#17211B]">{lastUpdate}</strong></>}</span>
        </div>
      </div>

      {/* Watchlist Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E5E7EB] rounded-lg p-3 shadow-sm">
        <div className="flex items-center gap-2">
          {Object.keys(WATCHLISTS).map((wl) => (
            <button
              key={wl}
              onClick={() => {
                setActiveWatchlist(wl);
                setCustomSymbols(WATCHLISTS[wl]);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                activeWatchlist === wl
                  ? 'bg-[#14532D] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#17211B] hover:bg-[#F0FDF4]'
              }`}
            >
              {wl}
            </button>
          ))}
        </div>

        {/* Add symbol form */}
        <form onSubmit={handleAddSymbol} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Add Symbol (e.g. AMD, META)..."
            value={newSymbolInput}
            onChange={(e) => setNewSymbolInput(e.target.value)}
            className="px-3 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 text-xs text-[#17211B] placeholder-[#64748B] rounded-md outline-none uppercase"
          />
          <button
            type="submit"
            className="flex items-center gap-1 px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-xs font-semibold text-white rounded-md transition-all shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>
      </div>

      {/* Live Quotes Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] text-[#64748B] bg-[#F0FDF4] border-b border-[#E5E7EB]">
                <th className="py-2.5 px-2 font-semibold">Instrument</th>
                <th className="py-2.5 px-2 font-semibold">Name</th>
                <th className="py-2.5 px-2 font-semibold text-right">Last Price</th>
                <th className="py-2.5 px-2 font-semibold text-right">1M %</th>
                <th className="py-2.5 px-2 font-semibold text-right">YTD %</th>
                <th className="py-2.5 px-2 font-semibold text-right">Volume</th>
                <th className="py-2.5 px-2 font-semibold text-right">1D Change</th>
                <th className="py-2.5 px-2 font-semibold text-right">1D Change %</th>
                <th className="py-2.5 px-2 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-xs font-mono-num">
              {customSymbols.map((sym) => {
                const q = quotes[sym];
                if (!q) return null;
                const isPositive = q.changePct >= 0;

                return (
                  <tr
                    key={sym}
                    onClick={() => navigate(`/market-data?symbol=${sym}`)}
                    className="hover:bg-[#F8FAF9] transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-2 font-bold text-[#17211B] flex items-center gap-2">
                      <Star className="w-3.5 h-3.5 text-[#D97706] fill-current" />
                      <span>{sym}</span>
                    </td>
                    <td className="py-3 px-2 text-[#64748B] font-sans truncate max-w-[140px]">{q.live ? q.name : 'No price found (simulated)'}</td>
                    <td className="py-3 px-2 text-right font-bold text-[#17211B]">${q.price.toFixed(2)}</td>
                    <td className="py-3 px-2 text-right text-[#64748B]">{signedPct(q.month)}</td>
                    <td className="py-3 px-2 text-right text-[#64748B]">{signedPct(q.ytd)}</td>
                    <td className="py-3 px-2 text-right text-[#64748B]">{(q.volume / 1e6).toFixed(1)}M</td>
                    <td className={`py-3 px-2 text-right font-medium ${isPositive ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                      {isPositive ? '+' : ''}{q.change.toFixed(2)}
                    </td>
                    <td className={`py-3 px-2 text-right font-bold flex items-center justify-end gap-0.5 ${isPositive ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                      {isPositive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                      <span>{signedPct(q.changePct)}</span>
                    </td>
                    <td className="py-3 px-2 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => navigate(`/returns?symbol=${sym}`)}
                          className="px-2 py-0.5 bg-white hover:bg-[#F0FDF4] text-[#14532D] border border-[#CBD5E1] hover:border-[#14532D] rounded text-[11px] font-medium transition-colors"
                        >
                          Analyze
                        </button>
                        <button
                          onClick={() => navigate(`/backtesting?symbol=${sym}`)}
                          className="px-2 py-0.5 bg-[#14532D] hover:bg-[#166534] text-white rounded text-[11px] font-medium transition-colors"
                        >
                          Backtest
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default LiveMarketPage;
