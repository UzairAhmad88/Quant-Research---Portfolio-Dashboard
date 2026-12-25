import React from 'react';
import { ArrowRight, Sparkles, LineChart, Network, Scale, FlaskConical, Play } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { adjClose, returnStats, simpleReturns } from '../../lib/quantCore.mjs';
import { getHistoricalBars } from '../../lib/realLifeEngine';

export const RecentResearchWidget: React.FC = () => {
  const navigate = useNavigate();

  const vol = returnStats(simpleReturns(getHistoricalBars('AAPL').slice(-253).map(adjClose))).annualized_volatility;
  const researchItems = [
    { id: 1, title: 'AI research report', subtitle: 'Plain-language summary of any stock', icon: Sparkles, iconColor: 'text-[#166534]', iconBg: 'bg-[#DCFCE7]', route: '/ai-analyst' },
    { id: 2, title: 'AAPL volatility', subtitle: `Last 12 months: ${(vol * 100).toFixed(1)}% annualized`, icon: LineChart, iconColor: 'text-[#D97706]', iconBg: 'bg-[#FEF3C7]', route: '/volatility?symbol=AAPL' },
    { id: 3, title: 'Correlation matrix', subtitle: 'How closely assets move together', icon: Network, iconColor: 'text-[#15803D]', iconBg: 'bg-[#DCFCE7]', route: '/correlation' },
    { id: 4, title: 'Risk engine', subtitle: 'Value at Risk, beta and drawdown', icon: Scale, iconColor: 'text-[#14532D]', iconBg: 'bg-[#F0FDF4]', route: '/risk' },
    { id: 5, title: 'Moving average backtest', subtitle: 'Test a rule on past prices', icon: FlaskConical, iconColor: 'text-[#2563EB]', iconBg: 'bg-[#DBEAFE]', route: '/backtesting?symbol=AAPL' },
  ];

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[10px] p-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)] flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB]">
        <h3 className="text-sm font-bold text-[#17211B] tracking-tight">Start Research</h3>
        <Link
          to="/research"
          className="text-xs text-[#14532D] hover:text-[#166534] flex items-center gap-1 font-semibold group transition-colors"
        >
          Notebook <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {/* Interactive List */}
      <div className="space-y-1.5 pt-2">
        {researchItems.map((item) => {
          const IconComp = item.icon;
          return (
            <div
              key={item.id}
              onClick={() => navigate(item.route)}
              role="button"
              tabIndex={0}
              className="flex items-center justify-between p-2 rounded-md hover:bg-[#F8FAF9] border border-transparent hover:border-[#E5E7EB] transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-1.5 rounded-md ${item.iconBg} ${item.iconColor} shrink-0 group-hover:scale-105 transition-transform`}>
                  <IconComp className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#17211B] group-hover:text-[#14532D] truncate">
                    {item.title}
                  </div>
                  <div className="text-[10px] text-[#64748B] truncate">{item.subtitle}</div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[#166534] bg-[#DCFCE7] border border-[#86EFAC] rounded group-hover:bg-[#14532D] group-hover:text-white group-hover:border-[#14532D] transition-all">
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>Open</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
