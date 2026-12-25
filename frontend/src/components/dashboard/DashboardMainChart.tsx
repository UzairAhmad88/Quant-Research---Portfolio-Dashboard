import React, { useState, useMemo } from 'react';
import { ChevronDown, Play, Eye } from 'lucide-react';
import { quote } from '../../lib/analytics';
import { sma } from '../../lib/quantCore.mjs';
import { getHistoricalBars, instrumentInfo } from '../../lib/realLifeEngine';
import { useNavigate } from 'react-router-dom';


export interface CandleData {
  date: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

const SYMBOLS = ['AAPL', 'MSFT', 'NVDA', 'SPY', 'QQQ', 'GOOGL', 'AMZN', 'TSLA'];
const DAYS: Record<string, number> = { '1M': 21, '3M': 63, '6M': 126, '1Y': 252, MAX: Infinity };

/** Combine daily candles into one candle per week or month. */
function groupCandles(daily: CandleData[], interval: string): CandleData[] {
  if (interval === 'Daily') return daily;
  const keyOf = (date: string) =>
    interval === 'Monthly' ? date.slice(0, 7) : String(Math.floor((Date.parse(date) / 86400000 + 3) / 7));
  const out: CandleData[] = [];
  let last = '';
  for (const c of daily) {
    const key = keyOf(c.date);
    if (key !== last) out.push({ ...c });
    else {
      const g = out[out.length - 1];
      Object.assign(g, { date: c.date, h: Math.max(g.h, c.h), l: Math.min(g.l, c.l), c: c.c, v: g.v + c.v });
    }
    last = key;
  }
  return out;
}

export interface DashboardMainChartProps {
  selectedSymbol?: string;
  onSelectSymbol?: (symbol: string) => void;
}

export const DashboardMainChart: React.FC<DashboardMainChartProps> = ({
  selectedSymbol = 'AAPL',
  onSelectSymbol,
}) => {
  const navigate = useNavigate();
  const [currentSymbol, setCurrentSymbol] = useState(selectedSymbol);
  const [activeTimeframe, setActiveTimeframe] = useState('6M');
  const [activeInterval, setActiveInterval] = useState('Daily');
  const [isIntervalOpen, setIsIntervalOpen] = useState(false);
  const [isSymbolOpen, setIsSymbolOpen] = useState(false);
  
  // Indicator Toggles
  const [showSMA50, setShowSMA50] = useState(true);
  const [showSMA200, setShowSMA200] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  
  // Interactive Hover Crosshair State
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Sync with prop if passed
  React.useEffect(() => {
    if (selectedSymbol && selectedSymbol !== currentSymbol) {
      setCurrentSymbol(selectedSymbol);
    }
  }, [selectedSymbol]);

  const handleSymbolChange = (sym: string) => {
    setCurrentSymbol(sym);
    setIsSymbolOpen(false);
    if (onSelectSymbol) onSelectSymbol(sym);
  };

  const currentData = { ...quote(currentSymbol), exchange: instrumentInfo(currentSymbol).exchange };
  const { candles, sma50Values, sma200Values } = useMemo(() => {
    const daily = getHistoricalBars(currentSymbol).map((b) => ({
      date: b.timestamp.slice(0, 10), o: b.open, h: b.high, l: b.low, c: b.close, v: b.volume / 1e6,
    }));
    // Averages always use daily closes, so SMA 50 means 50 trading days at every interval.
    const closes = daily.map((c) => c.c);
    const byDate = (values: (number | null)[]) => new Map(daily.map((c, i) => [c.date, values[i]]));
    const fast = byDate(sma(closes, 50));
    const slow = byDate(sma(closes, 200));
    const days = DAYS[activeTimeframe];
    const shown = groupCandles(days === Infinity ? daily : daily.slice(-days), activeInterval);
    return {
      candles: shown,
      sma50Values: shown.map((c) => fast.get(c.date) ?? null),
      sma200Values: shown.map((c) => slow.get(c.date) ?? null),
    };
  }, [currentSymbol, activeTimeframe, activeInterval]);
  const barWidth = Math.min(8, Math.max(0.6, (650 / candles.length) * 0.7));

  // Compute min and max price for auto-scaling
  const { minPrice, maxPrice, maxVol } = useMemo(() => {
    if (candles.length === 0) return { minPrice: 100, maxPrice: 200, maxVol: 100 };
    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = -Infinity;
    for (const s of [...sma50Values, ...sma200Values]) {
      if (s === null) continue;
      minP = Math.min(minP, s);
      maxP = Math.max(maxP, s);
    }
    for (const c of candles) {
      if (c.l < minP) minP = c.l;
      if (c.h > maxP) maxP = c.h;
      if (c.v > maxV) maxV = c.v;
    }
    const pad = (maxP - minP) * 0.1 || 5;
    return {
      minPrice: Math.floor(minP - pad),
      maxPrice: Math.ceil(maxP + pad),
      maxVol: maxV * 1.2 || 100,
    };
  }, [candles]);

  // SVG dimensions
  const svgWidth = 760;
  const svgHeight = 280;
  const priceChartHeight = showVolume ? 205 : 255;
  const topPad = 15;

  const pToY = (p: number) => {
    return priceChartHeight - ((p - minPrice) / (maxPrice - minPrice || 1)) * (priceChartHeight - topPad);
  };

  const maPoints = (values: (number | null)[]) =>
    values
      .map((v, i) => (v === null ? null : `${(35 + (i / (candles.length - 1 || 1)) * 650).toFixed(1)},${pToY(v).toFixed(1)}`))
      .filter(Boolean)
      .join(' ');
  const sma50Points = maPoints(sma50Values);
  const sma200Points = maPoints(sma200Values);

  // Active bar under crosshair or latest bar
  const activeBar = hoveredIdx !== null && candles[hoveredIdx] ? candles[hoveredIdx] : candles[candles.length - 1];
  const activeSma50 = hoveredIdx !== null ? sma50Values[hoveredIdx] : sma50Values[sma50Values.length - 1];
  const activeSma200 = hoveredIdx !== null ? sma200Values[hoveredIdx] : sma200Values[sma200Values.length - 1];

  const priceStep = (maxPrice - minPrice) / 4;
  const gridPrices = [
    maxPrice - priceStep * 0.5,
    maxPrice - priceStep * 1.5,
    maxPrice - priceStep * 2.5,
    maxPrice - priceStep * 3.5,
  ];

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[10px] p-4 shadow-[0_2px_8px_rgba(0,0,0,0.04)] flex flex-col justify-between">
      {/* Header controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
        <div className="flex items-center gap-3">
          {/* Symbol Dropdown Selector */}
          <div className="relative">
            <button
              onClick={() => setIsSymbolOpen(!isSymbolOpen)}
              className="flex items-center gap-2 px-3 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] hover:border-[#14532D] rounded-md text-[#17211B] font-bold transition-all shadow-2xs group"
            >
              <span className="text-sm tracking-tight text-[#17211B] group-hover:text-[#14532D]">{currentSymbol} — Price Chart</span>
              <span className="text-[11px] font-normal text-[#64748B] hidden md:inline">({currentData.name})</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#14532D]" />
            </button>

            {isSymbolOpen && (
              <div className="absolute left-0 mt-1 py-1.5 w-56 bg-white border border-[#E5E7EB] rounded-lg shadow-xl z-30 divide-y divide-[#E5E7EB]">
                {SYMBOLS.map((sym) => {
                  const inst = quote(sym);
                  return (
                    <button
                      key={sym}
                      onClick={() => handleSymbolChange(sym)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between text-xs hover:bg-[#F0FDF4] transition-colors ${
                        currentSymbol === sym ? 'bg-[#DCFCE7] text-[#14532D] font-bold' : 'text-[#334155]'
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-[#17211B]">{sym}</div>
                        <div className="text-[10px] text-[#64748B]">{inst.name}</div>
                      </div>
                      <div className="text-right font-mono-num text-xs font-semibold text-[#17211B]">
                        ${inst.price.toFixed(2)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-semibold text-[#166534] bg-[#DCFCE7] border border-[#86EFAC] rounded">
              {currentData.exchange}
            </span>
            <span className="text-xs font-mono-num font-bold text-[#17211B]">${currentData.price.toFixed(2)}</span>
            <span
              className={`text-xs font-mono-num flex items-center font-semibold ${
                currentData.changePct >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
              }`}
            >
              {currentData.changePct >= 0 ? '+' : ''}
              {currentData.change.toFixed(2)} ({currentData.changePct >= 0 ? '+' : ''}
              {currentData.changePct.toFixed(2)}%)
            </span>
          </div>
        </div>

        {/* Chart View Toggles & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Timeframe selector */}
          <div className="flex items-center bg-[#F8FAF9] border border-[#CBD5E1] rounded-md p-0.5">
            {['1M', '3M', '6M', '1Y', 'MAX'].map((tf) => (
              <button
                key={tf}
                onClick={() => setActiveTimeframe(tf)}
                className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-all ${
                  activeTimeframe === tf
                    ? 'bg-[#14532D] text-white shadow-2xs'
                    : 'text-[#64748B] hover:text-[#17211B] hover:bg-[#F0FDF4]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Interval dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsIntervalOpen(!isIntervalOpen)}
              className="flex items-center gap-1 px-2.5 py-1 bg-[#F8FAF9] border border-[#CBD5E1] text-[#64748B] hover:text-[#17211B] text-xs rounded-md"
            >
              <span>{activeInterval}</span>
              <ChevronDown className="w-3 h-3 text-[#64748B]" />
            </button>
            {isIntervalOpen && (
              <div className="absolute right-0 mt-1 py-1 w-24 bg-white border border-[#E5E7EB] rounded shadow-lg z-20 text-xs">
                {['Daily', 'Weekly', 'Monthly'].map((intv) => (
                  <button
                    key={intv}
                    onClick={() => {
                      setActiveInterval(intv);
                      setIsIntervalOpen(false);
                    }}
                    className="w-full text-left px-3 py-1 text-[#64748B] hover:text-[#14532D] hover:bg-[#F0FDF4]"
                  >
                    {intv}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Direct Strategy & Backtest Actions */}
          <button
            onClick={() => navigate(`/market-data?symbol=${currentSymbol}`)}
            title="View the price data"
            className="flex items-center gap-1 px-2 py-1 bg-white border border-[#CBD5E1] hover:border-[#14532D] text-[#64748B] hover:text-[#14532D] text-xs rounded-md transition-all shadow-2xs"
          >
            <Eye className="w-3.5 h-3.5 text-[#14532D]" />
            <span className="hidden lg:inline">Data</span>
          </button>

          <button
            onClick={() => navigate(`/backtesting?symbol=${currentSymbol}`)}
            title="Run Backtest on Symbol"
            className="flex items-center gap-1 px-2.5 py-1 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-md transition-all shadow-xs"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Backtest</span>
          </button>
        </div>
      </div>

      {/* OHLC and Indicator Toggles Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2 pb-2 text-xs border-b border-[#E5E7EB]">
        {/* Dynamic HUD Bar */}
        <div className="flex items-center gap-3 text-xs font-mono-num">
          <span className="text-[#64748B] text-[11px]">{activeBar?.date}</span>
          <span className="text-[#64748B]">
            O <strong className="text-[#17211B] font-medium">{activeBar?.o.toFixed(2)}</strong>
          </span>
          <span className="text-[#64748B]">
            H <strong className="text-[#15803D] font-medium">{activeBar?.h.toFixed(2)}</strong>
          </span>
          <span className="text-[#64748B]">
            L <strong className="text-[#DC2626] font-medium">{activeBar?.l.toFixed(2)}</strong>
          </span>
          <span className="text-[#64748B]">
            C <strong className="text-[#17211B] font-medium">{activeBar?.c.toFixed(2)}</strong>
          </span>
          <span className="text-[#64748B]">
            Vol <strong className="text-[#14532D] font-medium">{activeBar?.v.toFixed(1)}M</strong>
          </span>
        </div>

        {/* Interactive Indicator Checkboxes */}
        <div className="flex items-center gap-3 text-xs">
          <button
            onClick={() => setShowSMA50(!showSMA50)}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition-all ${
              showSMA50
                ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D] font-semibold'
                : 'bg-transparent border-[#CBD5E1] text-[#64748B] opacity-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#14532D]"></span>
            <span>SMA 50 ({activeSma50?.toFixed(2) ?? 'n/a'})</span>
          </button>

          <button
            onClick={() => setShowSMA200(!showSMA200)}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition-all ${
              showSMA200
                ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E] font-semibold'
                : 'bg-transparent border-[#CBD5E1] text-[#64748B] opacity-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#D97706]"></span>
            <span>SMA 200 ({activeSma200?.toFixed(2) ?? 'n/a'})</span>
          </button>

          <button
            onClick={() => setShowVolume(!showVolume)}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition-all ${
              showVolume
                ? 'bg-[#F0FDF4] border-[#DCFCE7] text-[#166534] font-semibold'
                : 'bg-transparent border-[#CBD5E1] text-[#64748B] opacity-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#16A34A]"></span>
            <span>Volume</span>
          </button>
        </div>
      </div>

      {/* Main Interactive Chart Canvas / SVG with Crosshair */}
      <div
        className="relative w-full h-[280px] overflow-hidden pt-1 cursor-crosshair"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-full select-none"
          preserveAspectRatio="none"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const mouseX = ((e.clientX - rect.left) / rect.width) * svgWidth;
            const idx = Math.round(((mouseX - 35) / 650) * (candles.length - 1));
            if (idx >= 0 && idx < candles.length) {
              setHoveredIdx(idx);
            }
          }}
        >
          <defs>
            <linearGradient id="vol-grad-green" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16A34A" stopOpacity={0.65} />
              <stop offset="100%" stopColor="#DCFCE7" stopOpacity={0.1} />
            </linearGradient>
            <linearGradient id="vol-grad-red" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#DC2626" stopOpacity={0.65} />
              <stop offset="100%" stopColor="#FEE2E2" stopOpacity={0.1} />
            </linearGradient>
          </defs>

          {/* Horizontal Grid lines */}
          {gridPrices.map((price) => {
            const y = pToY(price);
            return (
              <g key={price}>
                <line x1="30" y1={y} x2="690" y2={y} stroke="#E5E7EB" strokeDasharray="3 3" strokeWidth="0.8" />
                <text x="700" y={y + 3} fill="#64748B" fontSize="10" fontFamily="monospace">
                  {price.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Volume subpane separator */}
          {showVolume && (
            <>
              <line x1="30" y1="210" x2="690" y2="210" stroke="#E5E7EB" strokeWidth="1" />
              <text x="700" y="235" fill="#64748B" fontSize="9" fontFamily="monospace">
                {maxVol.toFixed(0)}M
              </text>
            </>
          )}

          {/* Candlesticks & Volume bars */}
          {candles.map((c, i) => {
            const x = 35 + (i / (candles.length - 1 || 1)) * 650;
            const isUp = c.c >= c.o;
            const yHigh = pToY(c.h);
            const yLow = pToY(c.l);
            const yOpen = pToY(c.o);
            const yClose = pToY(c.c);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyHeight = Math.max(Math.abs(yOpen - yClose), 1.5);
            const candleColor = isUp ? '#16A34A' : '#DC2626';
            const isHovered = hoveredIdx === i;

            // Volume bar
            const volHeight = showVolume ? (c.v / maxVol) * 45 : 0;
            const volY = 265 - volHeight;

            return (
              <g key={i}>
                {/* Volume bar */}
                {showVolume && (
                  <rect
                    x={x - barWidth / 2}
                    y={volY}
                    width={barWidth}
                    height={volHeight}
                    fill={isUp ? 'url(#vol-grad-green)' : 'url(#vol-grad-red)'}
                    opacity={isHovered ? 1 : 0.75}
                    rx="1"
                  />
                )}

                {/* Candle Wick */}
                <line
                  x1={x}
                  y1={yHigh}
                  x2={x}
                  y2={yLow}
                  stroke={candleColor}
                  strokeWidth={isHovered ? 2 : Math.min(1.2, barWidth / 2)}
                />

                {/* Candle Body */}
                <rect
                  x={x - barWidth / 2}
                  y={bodyTop}
                  width={barWidth}
                  height={bodyHeight}
                  fill={isUp ? '#16A34A' : '#DC2626'}
                  stroke={isHovered ? '#17211B' : candleColor}
                  strokeWidth={isHovered ? '1.5' : '0.5'}
                  rx="0.5"
                />
              </g>
            );
          })}

          {/* SMA 50 Line */}
          {showSMA50 && (
            <polyline
              fill="none"
              stroke="#14532D"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sma50Points}
            />
          )}

          {/* SMA 200 Line */}
          {showSMA200 && (
            <polyline
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sma200Points}
            />
          )}

          {/* Interactive Crosshair & Tooltip Overlay */}
          {hoveredIdx !== null && candles[hoveredIdx] && (
            <g>
              {/* Vertical Crosshair line */}
              <line
                x1={35 + (hoveredIdx / (candles.length - 1 || 1)) * 650}
                y1="10"
                x2={35 + (hoveredIdx / (candles.length - 1 || 1)) * 650}
                y2="265"
                stroke="#166534"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              {/* Horizontal Price Crosshair line */}
              <line
                x1="30"
                y1={pToY(candles[hoveredIdx].c)}
                x2="690"
                y2={pToY(candles[hoveredIdx].c)}
                stroke="#166534"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
            </g>
          )}

          {/* Right Y-axis live price tags */}
          <g transform={`translate(695, ${pToY(activeBar?.c || currentData.price) - 8})`}>
            <rect x="0" y="0" width="55" height="16" fill="#14532D" rx="2" />
            <text x="5" y="11" fill="#FFFFFF" fontSize="9" fontWeight="bold" fontFamily="monospace">
              {(activeBar?.c || currentData.price).toFixed(2)}
            </text>
          </g>

          {showSMA50 && activeSma50 && (
            <g transform={`translate(695, ${pToY(activeSma50 || 0) - 8})`}>
              <rect x="0" y="0" width="55" height="16" fill="#166534" rx="2" />
              <text x="5" y="11" fill="#DCFCE7" fontSize="9" fontWeight="bold" fontFamily="monospace">
                {(activeSma50 || 0).toFixed(2)}
              </text>
            </g>
          )}

          {showSMA200 && activeSma200 && (
            <g transform={`translate(695, ${pToY(activeSma200 || 0) - 8})`}>
              <rect x="0" y="0" width="55" height="16" fill="#D97706" rx="2" />
              <text x="5" y="11" fill="#FEF3C7" fontSize="9" fontWeight="bold" fontFamily="monospace">
                {(activeSma200 || 0).toFixed(2)}
              </text>
            </g>
          )}

          {/* X-Axis Date Labels */}
          {candles
            .filter((_, idx) => idx % Math.ceil(candles.length / 8) === 0 || idx === candles.length - 1)
            .map((c) => {
              const originalIdx = candles.findIndex((item) => item.date === c.date);
              const x = 35 + (originalIdx / (candles.length - 1 || 1)) * 650;

              return (
                <text
                  key={c.date}
                  x={x}
                  y="278"
                  fill="#64748B"
                  fontSize="9"
                  textAnchor="middle"
                  fontFamily="sans-serif"
                >
                  {candles.length > 1 && activeTimeframe === 'MAX' ? c.date.slice(0, 7) : c.date.slice(5)}
                </text>
              );
            })}
        </svg>
      </div>
    </div>
  );
};
