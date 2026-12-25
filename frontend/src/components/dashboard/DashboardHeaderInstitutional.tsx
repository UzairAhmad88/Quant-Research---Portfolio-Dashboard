import React, { useState, useEffect } from 'react';
import { RefreshCw, Play, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';


interface DashboardHeaderInstitutionalProps {
  onRefresh?: () => void;
  isFetching?: boolean;
}

export const DashboardHeaderInstitutional: React.FC<DashboardHeaderInstitutionalProps> = ({
  onRefresh,
  isFetching = false,
}) => {
  const navigate = useNavigate();
  const [timeString, setTimeString] = useState('');
  const [dateString, setDateString] = useState('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const dateOpts: Intl.DateTimeFormatOptions = {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      };
      const timeOpts: Intl.DateTimeFormatOptions = {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'UTC',
      };
      setDateString(now.toLocaleDateString('en-US', dateOpts));
      setTimeString(`${now.toLocaleTimeString('en-US', timeOpts)} (UTC)`);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-1">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold text-[#17211B] tracking-tight">Research Dashboard</h1>
        </div>

        <p className="text-xs text-[#64748B] mt-1">
          Real daily market prices, risk and return analysis, backtesting, and an AI analyst that explains the results.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Live Clock HUD */}
        <div className="text-right font-mono-num hidden sm:block">
          <div className="text-[11px] text-[#64748B]">{dateString}</div>
          <div className="text-xs font-semibold text-[#17211B] tracking-wide">{timeString}</div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isFetching}
              title="Refresh Market Data & Analytics"
              className="p-2 bg-white hover:bg-[#F0FDF4] border border-[#CBD5E1] hover:border-[#14532D] text-[#64748B] hover:text-[#14532D] rounded-lg transition-all shadow-2xs"
            >
              <RefreshCw className={`w-4 h-4 text-[#14532D] ${isFetching ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            onClick={() => navigate('/ai-analyst')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#F0FDF4] border border-[#CBD5E1] hover:border-[#14532D] text-xs font-medium text-[#17211B] rounded-lg transition-all shadow-2xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#14532D]" />
            <span className="hidden sm:inline">AI Analyst</span>
          </button>

          <button
            onClick={() => navigate('/backtesting')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-xs font-semibold text-white rounded-lg transition-all shadow-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>New Backtest</span>
          </button>
        </div>
      </div>
    </div>
  );
};
