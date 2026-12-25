import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { portfolioHeadline, quote, signedPct } from '../../lib/analytics';


interface MetricSparklineProps {
  data: number[];
  color: string;
  gradientId: string;
  hoverIndex: number | null;
}

const Sparkline: React.FC<MetricSparklineProps> = ({ data, color, gradientId, hoverIndex }) => {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 140;
  const height = 36;

  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - ((val - min) / range) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPoints = `0,${height} ${points} ${width},${height}`;

  return (
    <div className="w-full h-9 overflow-hidden relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible" preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <polygon points={areaPoints} fill={`url(#${gradientId})`} />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
        {hoverIndex !== null && data[hoverIndex] !== undefined && (
          <circle
            cx={(hoverIndex / (data.length - 1)) * width}
            cy={height - ((data[hoverIndex] - min) / range) * (height - 6) - 3}
            r="3"
            fill="#FFFFFF"
            stroke={color}
            strokeWidth="2"
          />
        )}
      </svg>
    </div>
  );
};

export interface DashboardKPIBarProps {
  onSelectInstrument?: (symbol: string) => void;
}

export const DashboardKPIBar: React.FC<DashboardKPIBarProps> = ({ onSelectInstrument }) => {
  const navigate = useNavigate();
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);

  const kpis = useMemo(() => {
    const { analytics: p, values, stats, rollingVolatility, rollingSharpe } = portfolioHeadline();
    const market = (symbol: string, label: string) => {
      const q = quote(symbol);
      return {
        id: symbol, label, value: q.price.toFixed(2), change: `${q.change >= 0 ? '+' : ''}${q.change.toFixed(2)} (${signedPct(q.changePct)})`,
        isPositive: q.change >= 0, sparkData: q.spark, route: `/market-data?symbol=${symbol}`, symbol,
      };
    };
    const spark = values.filter((_, i) => i % 10 === 0 || i === values.length - 1);
    const total = p.summary.total_return * 100;
    return [
      market('SPY', 'S&P 500 (SPY)'),
      market('QQQ', 'NASDAQ (QQQ)'),
      { id: 'portfolio', label: 'Portfolio Value', value: `$${p.summary.current_portfolio_value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`, change: `${signedPct(total)} since start`, isPositive: total >= 0, sparkData: spark, route: '/portfolio' },
      { id: 'returns', label: 'Annualized Return', value: signedPct(stats.annualized_return * 100), change: 'Model portfolio', isPositive: stats.annualized_return >= 0, sparkData: spark, route: '/portfolio' },
      { id: 'volatility', label: 'Annualized Volatility', value: `${(stats.annualized_volatility * 100).toFixed(2)}%`, change: `Daily: ${(stats.daily_volatility * 100).toFixed(2)}%`, isPositive: true, sparkData: rollingVolatility, route: '/volatility' },
      { id: 'sharpe', label: 'Sharpe Ratio', value: stats.sharpe.toFixed(2), change: `Max drawdown: ${(stats.max_drawdown * 100).toFixed(1)}%`, isPositive: stats.sharpe >= 0, sparkData: rollingSharpe, route: '/risk' },
    ].map((k) => ({ symbol: undefined as string | undefined, ...k, gradientId: `spark-${k.id}`, sparkColor: k.id === 'volatility' ? '#D97706' : k.isPositive ? '#16A34A' : '#DC2626' }));
  }, []);

  const handleCardClick = (kpi: (typeof kpis)[0]) => {
    if (kpi.symbol && onSelectInstrument) {
      onSelectInstrument(kpi.symbol);
    }
    navigate(kpi.route);
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {kpis.map((kpi, idx) => (
        <div
          key={kpi.id}
          onClick={() => handleCardClick(kpi)}
          onMouseEnter={() => setHoveredCard(idx)}
          onMouseLeave={() => setHoveredCard(null)}
          role="button"
          tabIndex={0}
          className="bg-white border border-[#E5E7EB] hover:border-[#14532D]/60 rounded-[10px] p-3.5 flex flex-col justify-between transition-all duration-200 group shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-md cursor-pointer transform hover:-translate-y-0.5"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#64748B] group-hover:text-[#14532D] transition-colors tracking-tight truncate">
                {kpi.label}
              </span>
              <ArrowUpRight className="w-3 h-3 text-[#64748B] group-hover:text-[#14532D] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="text-lg font-bold font-mono-num text-[#17211B] mt-1 tracking-tight truncate">
              {kpi.value}
            </div>
            <div
              className={`text-[10px] font-mono-num font-medium mt-0.5 truncate ${
                kpi.isPositive ? 'text-[#15803D]' : 'text-[#DC2626]'
              }`}
            >
              {kpi.change}
            </div>
          </div>
          <div className="mt-2 pt-1 border-t border-[#E5E7EB]">
            <Sparkline
              data={kpi.sparkData}
              color={kpi.sparkColor}
              gradientId={kpi.gradientId}
              hoverIndex={hoveredCard === idx ? kpi.sparkData.length - 1 : null}
            />
          </div>
        </div>
      ))}
    </div>
  );
};
