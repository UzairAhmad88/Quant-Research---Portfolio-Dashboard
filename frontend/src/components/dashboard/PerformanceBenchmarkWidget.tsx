import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, TrendingUp } from 'lucide-react';
import { performanceVsBenchmark, signedPct } from '../../lib/analytics';

const COLORS = { SPY: '#D97706', QQQ: '#2563EB', DIA: '#64748B' } as const;
type Benchmark = keyof typeof COLORS;

export const PerformanceBenchmarkWidget: React.FC = () => {
  const navigate = useNavigate();
  const [benchmark, setBenchmark] = useState<Benchmark>('SPY');
  const [hovered, setHovered] = useState<number | null>(null);
  const data = useMemo(() => performanceVsBenchmark(benchmark), [benchmark]);
  if (data.length < 2) return null;

  const all = data.flatMap((d) => [d.portfolio, d.benchmark, 0]);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const y = (v: number) => 140 - ((v - min) / (max - min || 1)) * 125;
  const x = (i: number) => 45 + (i / (data.length - 1)) * 440;
  const line = (key: 'portfolio' | 'benchmark') => data.map((d, i) => `${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(' ');
  const active = data[hovered ?? data.length - 1];
  const labels = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (data.length - 1)));

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[10px] p-4 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#E5E7EB] gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#14532D]" />
          <h3 className="text-sm font-bold text-[#17211B] tracking-tight">Performance vs Benchmark</h3>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center bg-[#F8FAF9] border border-[#CBD5E1] rounded-md p-0.5">
            {(Object.keys(COLORS) as Benchmark[]).map((b) => (
              <button
                key={b}
                onClick={() => setBenchmark(b)}
                className={`px-2 py-0.5 text-[11px] font-semibold rounded ${benchmark === b ? 'bg-[#14532D] text-white' : 'text-[#64748B] hover:bg-[#F0FDF4]'}`}
              >
                {b}
              </button>
            ))}
          </div>
          <button onClick={() => navigate('/portfolio')} className="text-xs text-[#14532D] flex items-center gap-1 font-semibold">
            Details <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-mono-num">
        <span className="text-[#64748B] text-[11px]">{active.date}</span>
        <span className="text-[#14532D] font-bold">Portfolio {signedPct(active.portfolio, 1)}</span>
        <span className="font-semibold" style={{ color: COLORS[benchmark] }}>{benchmark} {signedPct(active.benchmark, 1)}</span>
        <span className="text-[#64748B]">Difference {(active.portfolio - active.benchmark).toFixed(1)} points</span>
      </div>

      <svg
        viewBox="0 0 500 165"
        className="w-full h-[190px] select-none"
        preserveAspectRatio="none"
        onMouseLeave={() => setHovered(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((((e.clientX - r.left) / r.width) * 500 - 45) / 440) * (data.length - 1));
          setHovered(Math.min(Math.max(i, 0), data.length - 1));
        }}
      >
        {[min, (min + max) / 2, max].map((v) => (
          <g key={v}>
            <line x1="45" y1={y(v)} x2="485" y2={y(v)} stroke="#E5E7EB" strokeDasharray="3 3" />
            <text x="3" y={y(v) + 3} fill="#64748B" fontSize="9" fontFamily="monospace">{signedPct(v, 0)}</text>
          </g>
        ))}
        <polyline fill="none" stroke={COLORS[benchmark]} strokeWidth="1.8" points={line('benchmark')} />
        <polyline fill="none" stroke="#14532D" strokeWidth="2.2" points={line('portfolio')} />
        {hovered !== null && <line x1={x(hovered)} x2={x(hovered)} y1="10" y2="145" stroke="#166534" strokeDasharray="3 3" />}
        {labels.map((i) => (
          <text key={i} x={x(i)} y="160" fill="#64748B" fontSize="9" textAnchor="middle">{data[i].date.slice(0, 7)}</text>
        ))}
      </svg>
    </div>
  );
};
