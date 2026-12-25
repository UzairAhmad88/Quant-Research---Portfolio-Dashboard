import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronUp, ChevronDown, Play, LineChart } from 'lucide-react';
import { quote, signedPct } from '../../lib/analytics';


export interface TopInstrumentsTableProps {
  onSelectInstrument?: (symbol: string) => void;
  activeSymbol?: string;
}

interface InstrumentRow {
  symbol: string;
  name: string;
  price: number;
  day: number;
  month: number;
  ytd: number;
}

export const TopInstrumentsTable: React.FC<TopInstrumentsTableProps> = ({
  onSelectInstrument,
  activeSymbol = 'AAPL',
}) => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<keyof InstrumentRow>('ytd');
  const [sortAsc, setSortAsc] = useState(false);

  const rawInstruments = useMemo<InstrumentRow[]>(
    () => ['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'GOOGL', 'AMZN'].map((s) => {
      const q = quote(s);
      return { symbol: s, name: q.name, price: q.price, day: q.changePct, month: q.month, ytd: q.ytd };
    }),
    []
  );

  const handleSort = (field: keyof InstrumentRow) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const filteredInstruments = useMemo(() => {
    return rawInstruments
      .filter(
        (inst) =>
          inst.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
          inst.name.toLowerCase().includes(searchTerm.toLowerCase())
      )
      .sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortAsc ? valA - valB : valB - valA;
        }
        return sortAsc
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
  }, [rawInstruments, searchTerm, sortField, sortAsc]);

  const handleRowClick = (symbol: string) => {
    if (onSelectInstrument) {
      onSelectInstrument(symbol);
    }
  };

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 shadow-sm flex flex-col justify-between">
      {/* Header with Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#E5E7EB] gap-2">
        <h3 className="text-sm font-bold text-[#17211B] tracking-tight">Top Instruments</h3>

        <div className="relative w-full sm:w-44">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter symbols..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-8 pr-2.5 py-1 bg-[#F8FAF9] border border-[#CBD5E1] focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 rounded text-xs text-[#17211B] placeholder-[#64748B] outline-none transition-colors"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto pt-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] text-[#64748B] bg-[#F0FDF4] border-b border-[#E5E7EB]">
              <th
                onClick={() => handleSort('symbol')}
                className="py-2 px-2 font-semibold cursor-pointer hover:text-[#17211B] transition-colors"
              >
                <div className="flex items-center gap-1">
                  Symbol {sortField === 'symbol' && (sortAsc ? <ChevronUp className="w-3 h-3 text-[#14532D]" /> : <ChevronDown className="w-3 h-3 text-[#14532D]" />)}
                </div>
              </th>
              <th className="py-2 px-2 font-semibold">Name</th>
              <th
                onClick={() => handleSort('price')}
                className="py-2 px-2 font-semibold text-right cursor-pointer hover:text-[#17211B] transition-colors"
              >
                <div className="flex items-center justify-end gap-1">
                  Price {sortField === 'price' && (sortAsc ? <ChevronUp className="w-3 h-3 text-[#14532D]" /> : <ChevronDown className="w-3 h-3 text-[#14532D]" />)}
                </div>
              </th>
              <th
                onClick={() => handleSort('day')}
                className="py-2 px-2 font-semibold text-right cursor-pointer hover:text-[#17211B] transition-colors"
              >
                <div className="flex items-center justify-end gap-1">
                  1D % {sortField === 'day' && (sortAsc ? <ChevronUp className="w-3 h-3 text-[#14532D]" /> : <ChevronDown className="w-3 h-3 text-[#14532D]" />)}
                </div>
              </th>
              <th
                onClick={() => handleSort('month')}
                className="py-2 px-2 font-semibold text-right cursor-pointer hover:text-[#17211B] transition-colors"
              >
                <div className="flex items-center justify-end gap-1">
                  1M % {sortField === 'month' && (sortAsc ? <ChevronUp className="w-3 h-3 text-[#14532D]" /> : <ChevronDown className="w-3 h-3 text-[#14532D]" />)}
                </div>
              </th>
              <th
                onClick={() => handleSort('ytd')}
                className="py-2 px-2 font-semibold text-right cursor-pointer hover:text-[#17211B] transition-colors"
              >
                <div className="flex items-center justify-end gap-1">
                  YTD % {sortField === 'ytd' && (sortAsc ? <ChevronUp className="w-3 h-3 text-[#14532D]" /> : <ChevronDown className="w-3 h-3 text-[#14532D]" />)}
                </div>
              </th>
              <th className="py-2 px-2 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB] text-xs font-mono-num">
            {filteredInstruments.map((item) => {
              const isSelected = activeSymbol === item.symbol;
              return (
                <tr
                  key={item.symbol}
                  onClick={() => handleRowClick(item.symbol)}
                  className={`hover:bg-[#F8FAF9] transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#DCFCE7] border-l-2 border-[#14532D]' : ''
                  }`}
                >
                  <td className="py-2.5 px-2 font-bold text-[#17211B] tracking-tight flex items-center gap-1.5">
                    {item.symbol}
                    {isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse"></span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-[#64748B] font-sans truncate max-w-[110px]">{item.name}</td>
                  <td className="py-2.5 px-2 text-right text-[#17211B] font-medium">${item.price.toFixed(2)}</td>
                  <td className={`py-2.5 px-2 text-right font-medium ${item.day >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                    {signedPct(item.day)}
                  </td>
                  <td className={`py-2.5 px-2 text-right font-medium ${item.month >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                    {signedPct(item.month)}
                  </td>
                  <td className={`py-2.5 px-2 text-right font-medium ${item.ytd >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                    {signedPct(item.ytd, 1)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => navigate(`/returns?symbol=${item.symbol}`)}
                        title="Analyze Returns & Risk"
                        className="p-1 hover:bg-[#F0FDF4] text-[#64748B] hover:text-[#14532D] rounded transition-colors"
                      >
                        <LineChart className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => navigate(`/backtesting?symbol=${item.symbol}`)}
                        title="Launch Strategy Backtest"
                        className="p-1 hover:bg-[#F0FDF4] text-[#64748B] hover:text-[#15803D] rounded transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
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
  );
};
