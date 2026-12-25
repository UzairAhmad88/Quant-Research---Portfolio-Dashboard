import React, { useState, useEffect } from 'react';
import { PageContainer } from '../components/layout/PageContainer';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { MarketChart } from '../components/charts/MarketChart';
import { ChartToolbar } from '../components/charts/ChartToolbar';
import { FullscreenChartModal } from '../components/charts/FullscreenChartModal';
import { AddInstrumentModal } from '../components/modals/AddInstrumentModal';
import { IngestionDetailModal } from '../components/modals/IngestionDetailModal';
import { DataQualityPanel } from '../components/market-data/DataQualityPanel';
import { QualityIssuesDrawer } from '../components/market-data/QualityIssuesDrawer';
import { LatestMarketDataPanel } from '../components/market-data/LatestMarketDataPanel';
import { useLatestMarketData, useRefreshLatestMarketData } from '../hooks/useLatestMarketData';
import { ExportMenu } from '../components/common/ExportMenu';
import { getMarketDataExportUrl } from '../services/exportService';

import {
  fetchInstruments,
  updateInstrument,
  fetchMarketData,
  queryMarketData,
  fetchCoverage,
  fetchIngestionLogs,
  fetchMarketDataQuality,
  exportMarketDataCsv,
  InstrumentItem,
  IngestionSummary,
  CoverageInfo,
  IngestionLogItem,
  OHLCVItem,
  QualityReportItem,
} from '../lib/apiClient';

import {
  Search,
  Database,
  RefreshCw,
  AlertTriangle,
  Calendar,
  Download,
  Plus,
  ArrowUpDown,
  Power,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Activity,
  CheckCircle2,
} from 'lucide-react';

import { useResearchContext } from '../hooks/useResearchContext';
import { ResearchContextBar } from '../components/navigation/ResearchContextBar';
import { Breadcrumbs } from '../components/navigation/Breadcrumbs';

export const MarketDataPage: React.FC = () => {
  const { context } = useResearchContext();

  // Instrument Master State
  const [instruments, setInstruments] = useState<InstrumentItem[]>([]);
  const [selectedInstrument, setSelectedInstrument] = useState<InstrumentItem | null>(null);
  const [instSearchQuery, setInstSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isLoadingInstruments, setIsLoadingInstruments] = useState(true);

  // Date Range Presets State
  const todayStr = new Date().toISOString().split('T')[0];
  const fiveYearsAgoStr = new Date(Date.now() - 5 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [startDate, setStartDate] = useState(context.startDate || fiveYearsAgoStr);
  const [endDate, setEndDate] = useState(context.endDate || todayStr);
  const [activePreset, setActivePreset] = useState<string>(context.rangePreset || '5Y');
  const [frequency] = useState('DAILY');
  const [provider] = useState('yahoo_finance');
  const [forceRefresh, setForceRefresh] = useState(false);

  // Coverage & Acquisition State
  const [coverage, setCoverage] = useState<CoverageInfo | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchSummary, setFetchSummary] = useState<IngestionSummary | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Data Table & Sorting State
  const [bars, setBars] = useState<OHLCVItem[]>([]);
  const [totalBars, setTotalBars] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [isLoadingBars, setIsLoadingBars] = useState(false);

  // Data Quality State
  const [qualityReport, setQualityReport] = useState<QualityReportItem | null>(null);
  const [isLoadingQuality, setIsLoadingQuality] = useState(false);
  const [isQualityDrawerOpen, setIsQualityDrawerOpen] = useState(false);

  // Ingestion Logs State
  const [ingestionLogs, setIngestionLogs] = useState<IngestionLogItem[]>([]);
  const [selectedLog, setSelectedLog] = useState<IngestionLogItem | null>(null);
  const [isLogsOpen, setIsLogsOpen] = useState(false);

  // Deactivation Confirmation Modal State
  const [isDeactivating, setIsDeactivating] = useState(false);

  // Latest Market Data State & Mutation
  const {
    data: latestData,
    isLoading: isLoadingLatest,
    error: latestError,
    refetch: refetchLatest,
  } = useLatestMarketData(selectedInstrument?.id, selectedInstrument?.symbol);

  const refreshLatestMutation = useRefreshLatestMarketData();

  const handleRefreshLatest = () => {
    if (!selectedInstrument) return;
    refreshLatestMutation.mutate({
      instrumentId: selectedInstrument.id,
      symbol: selectedInstrument.symbol,
      frequency: 'DAILY',
      provider: 'yahoo_finance',
    });
  };

  // 1. Load instruments list & sync URL context

  const loadInstrumentsList = async () => {
    setIsLoadingInstruments(true);
    try {
      const res = await fetchInstruments({ limit: 100 });
      setInstruments(res.items);
      if (res.items.length > 0) {
        const matched = res.items.find(
          (i) =>
            (context.symbol && i.symbol.toUpperCase() === context.symbol.toUpperCase()) ||
            (context.instrumentId && i.id === context.instrumentId)
        );
        setSelectedInstrument(matched || res.items[0]);
      }
    } catch {
      setInstruments([]);
    } finally {
      setIsLoadingInstruments(false);
    }
  };

  useEffect(() => {
    loadInstrumentsList();
  }, [context.symbol, context.instrumentId]);

  // 2. Load Coverage, Ingestion Logs, Quality Report, and OHLCV Data when selected instrument or range changes
  const loadWorkspaceData = async () => {
    if (!selectedInstrument) return;
    setIsLoadingBars(true);
    setIsLoadingQuality(true);

    try {
      // Fetch Coverage
      const cov = await fetchCoverage(
        selectedInstrument.id,
        new Date(startDate).toISOString(),
        new Date(endDate).toISOString()
      );
      setCoverage(cov);

      // Fetch Quality Report
      fetchMarketDataQuality(
        selectedInstrument.id,
        new Date(startDate).toISOString(),
        new Date(endDate).toISOString(),
        frequency
      )
        .then(setQualityReport)
        .catch(() => setQualityReport(null))
        .finally(() => setIsLoadingQuality(false));


      // Fetch Bars
      const res = await queryMarketData({
        instrument_id: selectedInstrument.id,
        frequency: frequency,
        start_date: new Date(startDate).toISOString(),
        end_date: new Date(endDate).toISOString(),
        limit: 10000, // the chart needs the whole range; the table pages through it below
      });

      // Apply sorting if needed
      let fetchedBars = res.items;
      if (sortOrder === 'asc') {
        fetchedBars = [...fetchedBars].sort(
          (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
      } else {
        fetchedBars = [...fetchedBars].sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
      }

      setBars(fetchedBars);
      setTotalBars(res.total);

      // Fetch Ingestion Logs
      const logs = await fetchIngestionLogs(selectedInstrument.id, 10);
      setIngestionLogs(logs);
    } catch {
      setBars([]);
      setTotalBars(0);
      setCoverage(null);
    } finally {
      setIsLoadingBars(false);
    }
  };

  useEffect(() => {
    loadWorkspaceData();
  }, [selectedInstrument, startDate, endDate, sortOrder, frequency]);

  // Date Range Presets Handler
  const handlePresetChange = (preset: string) => {
    setActivePreset(preset);
    const end = new Date();
    let start = new Date();

    switch (preset) {
      case '1M':
        start.setMonth(end.getMonth() - 1);
        break;
      case '3M':
        start.setMonth(end.getMonth() - 3);
        break;
      case '6M':
        start.setMonth(end.getMonth() - 6);
        break;
      case '1Y':
        start.setFullYear(end.getFullYear() - 1);
        break;
      case '3Y':
        start.setFullYear(end.getFullYear() - 3);
        break;
      case '5Y':
        start.setFullYear(end.getFullYear() - 5);
        break;
      case 'MAX':
        start.setFullYear(end.getFullYear() - 20);
        break;
    }

    setStartDate(start.toISOString().split('T')[0]);
    setEndDate(end.toISOString().split('T')[0]);
    setPage(1);
  };

  // Acquisition Trigger Handler
  const handleFetchData = async (force: boolean = false) => {
    if (!selectedInstrument) return;
    setIsFetching(true);
    setFetchError(null);
    setFetchSummary(null);

    try {
      const res = await fetchMarketData({
        instrument_id: selectedInstrument.id,
        symbol: selectedInstrument.symbol,
        start_date: new Date(startDate).toISOString(),
        end_date: new Date(endDate).toISOString(),
        frequency: frequency,
        provider: provider,
        force_refresh: force || forceRefresh,
      });

      setFetchSummary(res.summary);
      setPage(1);
      await loadWorkspaceData();
      refetchLatest();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Acquisition request failed.';
      setFetchError(message);
    } finally {
      setIsFetching(false);
    }

  };

  // CSV Export Handler
  const handleExportCsv = async () => {
    if (!selectedInstrument) return;
    try {
      const csvStr = await exportMarketDataCsv(
        selectedInstrument.id,
        new Date(startDate).toISOString(),
        new Date(endDate).toISOString()
      );

      const blob = new Blob([csvStr], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedInstrument.symbol}_market_data.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      alert(`CSV Export error: ${err instanceof Error ? err.message : 'Export failed'}`);
    }
  };

  // Toggle Active Status Handler
  const handleToggleActive = async () => {
    if (!selectedInstrument) return;
    setIsDeactivating(true);
    try {
      const updated = await updateInstrument(selectedInstrument.id, {
        active: !selectedInstrument.active,
      });
      setSelectedInstrument(updated);
      await loadInstrumentsList();
    } catch (err: unknown) {
      alert(`Status update error: ${err instanceof Error ? err.message : 'Update failed'}`);
    } finally {
      setIsDeactivating(false);
    }
  };

  const filteredInstruments = instruments.filter(
    (i) =>
      i.symbol.toLowerCase().includes(instSearchQuery.toLowerCase()) ||
      i.name.toLowerCase().includes(instSearchQuery.toLowerCase())
  );

  return (
    <PageContainer
      eyebrow="Quantitative Research Workspace"
      title="Market Data & Interactive Visualization"
      description="Interactive OHLCV research charting engine, timestamp validation, database coverage analysis, and historical data export."
      action={
        <div className="flex items-center gap-2">
          <ExportMenu
            disabled={!selectedInstrument || totalBars === 0}
            options={[
              {
                id: 'market-data-csv',
                label: 'Market Data CSV',
                format: 'csv',
                url: getMarketDataExportUrl({
                  instrumentId: selectedInstrument?.id || '',
                  format: 'csv',
                  startDate: context.startDate,
                  endDate: context.endDate,
                  frequency: 'DAILY',
                }),
                description: 'Historical OHLCV observations',
              },
              {
                id: 'market-data-json',
                label: 'Market Data JSON',
                format: 'json',
                url: getMarketDataExportUrl({
                  instrumentId: selectedInstrument?.id || '',
                  format: 'json',
                  startDate: context.startDate,
                  endDate: context.endDate,
                  frequency: 'DAILY',
                }),
                description: 'Machine-readable payload with metadata',
              },
            ]}
          />
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded text-xs font-semibold transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Instrument
          </button>
        </div>
      }
    >
      <div className="col-span-12 space-y-3">
        <Breadcrumbs items={[{ label: 'Market Data' }, { label: selectedInstrument?.symbol || 'Instrument' }]} />
        <ResearchContextBar availableInstruments={instruments} />
      </div>

      {/* Workspace Main Grid */}
      <div className="col-span-12 grid grid-cols-12 gap-5">
        {/* Left Sidebar: Instrument Master List (3 cols) */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-3">
          <Card title="Saved Instrument Universe">
            {/* Search filter */}
            <div className="relative mb-3">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
              <input
                type="text"
                placeholder="Filter saved symbols..."
                value={instSearchQuery}
                onChange={(e) => setInstSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-xs text-[#17211B] placeholder-[#64748B] focus:outline-none focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20"
              />
            </div>

            {/* List */}
            {isLoadingInstruments ? (
              <div className="py-8 text-center text-xs text-[#64748B]">
                <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-[#14532D]" />
                Loading instruments...
              </div>
            ) : filteredInstruments.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#64748B]">
                No instruments found. Click &quot;Add Instrument&quot; above to register symbols.
              </div>
            ) : (
              <div className="space-y-1 max-h-[500px] overflow-y-auto pr-1">
                {filteredInstruments.map((inst) => {
                  const isSelected = selectedInstrument?.id === inst.id;
                  return (
                    <button
                      key={inst.id}
                      onClick={() => {
                        setSelectedInstrument(inst);
                        setPage(1);
                      }}
                      className={`w-full text-left p-2.5 rounded text-xs transition-colors flex items-center justify-between border ${
                        isSelected
                          ? 'bg-[#DCFCE7] border-[#14532D] text-[#14532D] font-semibold'
                          : 'bg-white border-[#E5E7EB] text-[#17211B] hover:bg-[#F8FAF9]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5 font-bold font-mono-num text-[#17211B]">
                          <span>{inst.symbol}</span>
                          {!inst.active && (
                            <span className="text-[10px] text-[#DC2626] font-normal">(Inactive)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate max-w-[140px]">{inst.name}</div>
                      </div>
                      <Badge variant="default" className="text-[10px] px-1.5 py-0.5">
                        {inst.asset_type}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right Main Panel: Selected Instrument Research Workspace (9 cols) */}
        <div className="col-span-12 lg:col-span-9 flex flex-col gap-4">
          {selectedInstrument ? (
            <>
              {/* Header Card */}
              <Card>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="text-xl font-bold font-mono-num text-[#17211B]">{selectedInstrument.symbol}</h2>
                      <Badge variant="info">{selectedInstrument.asset_type}</Badge>
                      <Badge variant={selectedInstrument.active ? 'success' : 'danger'}>
                        {selectedInstrument.active ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#94A3B8] mt-1">
                      {selectedInstrument.name} · {selectedInstrument.exchange} · {selectedInstrument.currency} · Provider Symbol: <code className="text-[#3B82F6] font-mono-num">{selectedInstrument.provider_symbol || selectedInstrument.symbol}</code>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleToggleActive}
                      disabled={isDeactivating}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors border ${
                        selectedInstrument.active
                          ? 'bg-white text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]'
                          : 'bg-[#14532D]/20 text-[#4ADE80] border-[#22C55E]/40 hover:bg-[#14532D]/40'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {selectedInstrument.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </div>
              </Card>

              {/* Latest Market Data Panel */}
              <LatestMarketDataPanel
                data={latestData}
                isLoading={isLoadingLatest}
                isRefreshing={refreshLatestMutation.isPending}
                error={latestError}
                onRefresh={handleRefreshLatest}
              />

              {/* Data Range Presets & Acquisition Controls Bar */}
              <Card title="Acquisition Controls & Range Presets">
                <div className="space-y-3">
                  {/* Preset Toolbar */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <span className="text-xs text-[#64748B] font-mono-num mr-1">Presets:</span>
                    {['1M', '3M', '6M', '1Y', '3Y', '5Y', 'MAX'].map((preset) => (
                      <button
                        key={preset}
                        onClick={() => handlePresetChange(preset)}
                        className={`px-3 py-1 rounded text-xs font-mono-num font-medium transition-colors ${
                          activePreset === preset
                            ? 'bg-[#14532D] text-white font-semibold shadow-sm'
                            : 'bg-[#F8FAF9] text-[#64748B] border border-[#CBD5E1] hover:bg-[#F0FDF4] hover:text-[#17211B]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {/* Date Input Pickers */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1 font-semibold">Start Date</label>
                      <div className="relative">
                        <Calendar className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => {
                            setStartDate(e.target.value);
                            setActivePreset('CUSTOM');
                          }}
                          className="w-full pl-8 pr-2 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-xs text-[#17211B] focus:outline-none focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 font-mono-num"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1 font-semibold">End Date</label>
                      <div className="relative">
                        <Calendar className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => {
                            setEndDate(e.target.value);
                            setActivePreset('CUSTOM');
                          }}
                          className="w-full pl-8 pr-2 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-xs text-[#17211B] focus:outline-none focus:border-[#14532D] focus:ring-1 focus:ring-[#14532D]/20 font-mono-num"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1 font-semibold">Frequency</label>
                      <select
                        value={frequency}
                        disabled
                        className="w-full px-2 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-xs text-[#17211B] opacity-75"
                      >
                        <option value="DAILY">Daily (1d)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1 font-semibold">Provider</label>
                      <select
                        value={provider}
                        disabled
                        className="w-full px-2 py-1.5 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-xs text-[#17211B] opacity-75"
                      >
                        <option value="yahoo_finance">Yahoo Finance</option>
                      </select>
                    </div>
                  </div>

                  {/* Actions & Force Refresh */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-[#64748B] hover:text-[#17211B]">
                      <input
                        type="checkbox"
                        checked={forceRefresh}
                        onChange={(e) => setForceRefresh(e.target.checked)}
                        className="rounded border-[#CBD5E1] text-[#14532D] focus:ring-[#14532D]"
                      />
                      Force Refresh (Ignore Cache)
                    </label>

                    <button
                      onClick={() => handleFetchData(false)}
                      disabled={isFetching}
                      className="flex items-center gap-2 px-4 py-2 bg-[#14532D] hover:bg-[#166534] text-white rounded text-xs font-semibold transition-colors disabled:opacity-50 shadow-sm"
                    >
                      {isFetching ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          Fetching Data...
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          Fetch Market Data
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {fetchError && (
                  <div className="mt-3 p-3 bg-[#FEE2E2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B] flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold block">Acquisition Failure:</span>
                      {fetchError}
                    </div>
                  </div>
                )}
              </Card>

              {/* Coverage & Missing Range Awareness Banner */}
              {coverage && (
                <div className="p-3 bg-card border border-border rounded-xl text-xs font-mono-num flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-xs">
                  <div className="flex items-center gap-2 text-text-secondary">
                    <Database className="h-4 w-4 text-forest-700 shrink-0" />
                    <div>
                      <span className="text-text-primary font-medium">Price history: </span>
                      {coverage.min_timestamp ? (
                        <span>
                          {new Date(coverage.min_timestamp).toLocaleDateString()} to {new Date(coverage.max_timestamp!).toLocaleDateString()} ({coverage.total_bars} bars stored)
                        </span>
                      ) : (
                        <span className="text-amber-700">No historical data stored in DB</span>
                      )}
                    </div>
                  </div>

                  {coverage.has_missing_range && (
                    <div className="flex items-center gap-2">
                      <span className="text-amber-700 text-[11px] font-medium flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" /> Missing Coverage Gap Detected
                      </span>
                      <button
                        onClick={() => handleFetchData(false)}
                        className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 rounded-lg text-[11px] font-medium transition-colors shadow-xs"
                      >
                        Fetch Missing Data
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Ingestion Result Summary */}
              {fetchSummary && (
                <div className="p-3 bg-forest-50/70 border border-forest-200 rounded-xl text-xs font-mono-num space-y-2 shadow-xs">
                  <div className="flex items-center justify-between text-forest-800">
                    <span className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-forest-600" /> Acquisition Complete ({fetchSummary.status})
                    </span>
                    <span className="text-[11px] text-text-muted">Duration: {fetchSummary.duration_ms} ms</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                    <div className="bg-white p-1.5 rounded-lg border border-forest-100 shadow-xs">
                      <span className="text-text-muted block text-[10px]">Received</span>
                      <span className="font-semibold text-text-primary">{fetchSummary.rows_received}</span>
                    </div>
                    <div className="bg-white p-1.5 rounded-lg border border-forest-100 shadow-xs">
                      <span className="text-text-muted block text-[10px]">Inserted</span>
                      <span className="font-semibold text-forest-700">{fetchSummary.rows_inserted}</span>
                    </div>
                    <div className="bg-white p-1.5 rounded-lg border border-forest-100 shadow-xs">
                      <span className="text-text-muted block text-[10px]">Skipped</span>
                      <span className="font-semibold text-blue-700">{fetchSummary.rows_skipped}</span>
                    </div>
                    <div className="bg-white p-1.5 rounded-lg border border-forest-100 shadow-xs">
                      <span className="text-text-muted block text-[10px]">Invalid</span>
                      <span className="font-semibold text-rose-600">{fetchSummary.rows_invalid}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Data Quality & Storage Integrity Panel */}
              <DataQualityPanel
                report={qualityReport}
                isLoading={isLoadingQuality}
                onOpenIssuesDrawer={() => setIsQualityDrawerOpen(true)}
              />

              {/* Interactive Institutional Market Chart */}
              <div className="space-y-0">
                <ChartToolbar activePreset={activePreset} onPresetChange={handlePresetChange} />
                <MarketChart
                  bars={bars}
                  symbol={selectedInstrument.symbol}
                  height={360}
                  isLoading={isLoadingBars}
                  onFetchClick={() => handleFetchData(false)}
                />
              </div>


              {/* Fullscreen Modal View */}
              <FullscreenChartModal
                bars={bars}
                symbol={selectedInstrument.symbol}
                activePreset={activePreset}
                onPresetChange={handlePresetChange}
              />

              {/* Historical Data Table */}
              <Card
                title="Historical OHLCV Data Records"
                action={
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleExportCsv}
                      disabled={bars.length === 0}
                      className="flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-forest-50 text-text-primary rounded-lg text-xs font-medium transition-colors disabled:opacity-40 border border-border shadow-xs"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-forest-600" />
                      Export CSV
                    </button>
                    <span className="text-xs text-text-muted font-mono-num">
                      Total: {totalBars.toLocaleString()}
                    </span>
                  </div>
                }
              >
                {isLoadingBars ? (
                  <div className="py-12 text-center text-xs text-text-muted">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-forest-600" />
                    Loading database records...
                  </div>
                ) : bars.length === 0 ? (
                  <div className="py-12 text-center text-xs text-text-muted">
                    No historical data available for selected range. Click &quot;Fetch Market Data&quot; to download series.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-text-secondary font-medium bg-forest-50/50">
                          <th className="py-2.5 px-3">
                            <button
                              onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
                              className="flex items-center gap-1 hover:text-text-primary"
                            >
                              Date (UTC)
                              <ArrowUpDown className="h-3 w-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right">Open</th>
                          <th className="py-2.5 px-3 text-right">High</th>
                          <th className="py-2.5 px-3 text-right">Low</th>
                          <th className="py-2.5 px-3 text-right">Close</th>
                          <th className="py-2.5 px-3 text-right">Adj Close</th>
                          <th className="py-2.5 px-3 text-right">Volume</th>
                          <th className="py-2.5 px-3 text-center">Provider</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60 font-mono-num text-text-primary">
                        {bars.slice((page - 1) * pageSize, page * pageSize).map((bar) => (
                          <tr key={bar.id} className="hover:bg-forest-50/40 transition-colors">
                            <td className="py-2 px-3 text-text-secondary">
                              {new Date(bar.timestamp).toLocaleDateString()}
                            </td>
                            <td className="py-2 px-3 text-right">${bar.open.toFixed(2)}</td>
                            <td className="py-2 px-3 text-right text-forest-600 font-medium">${bar.high.toFixed(2)}</td>
                            <td className="py-2 px-3 text-right text-rose-600 font-medium">${bar.low.toFixed(2)}</td>
                            <td className="py-2 px-3 text-right font-bold text-text-primary">${bar.close.toFixed(2)}</td>
                            <td className="py-2 px-3 text-right text-text-secondary">
                              {bar.adjusted_close ? `$${bar.adjusted_close.toFixed(2)}` : '-'}
                            </td>
                            <td className="py-2 px-3 text-right text-text-secondary">
                              {bar.volume.toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <Badge variant="default" className="text-[10px]">
                                {bar.provider}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Pagination */}
                    <div className="flex items-center justify-between pt-3 mt-2 border-t border-border text-xs font-mono-num">
                      <span className="text-text-muted">
                        Page {page} of {Math.max(1, Math.ceil(totalBars / pageSize))} ({totalBars} total rows)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 bg-white hover:bg-forest-50 text-text-primary rounded-lg border border-border disabled:opacity-40 transition-colors shadow-xs"
                        >
                          Previous
                        </button>
                        <button
                          disabled={page >= Math.ceil(totalBars / pageSize)}
                          onClick={() => setPage((p) => p + 1)}
                          className="px-2.5 py-1 bg-white hover:bg-forest-50 text-text-primary rounded-lg border border-border disabled:opacity-40 transition-colors shadow-xs"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>

              {/* Collapsible Ingestion Audit History */}
              <Card
                title="Acquisition Audit History"
                action={
                  <button
                    onClick={() => setIsLogsOpen((o) => !o)}
                    className="flex items-center gap-1 text-xs text-[#14532D] hover:text-[#166534] font-semibold"
                  >
                    {isLogsOpen ? (
                      <>
                        <ChevronUp className="h-4 w-4" /> Hide History
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-4 w-4" /> Show History ({ingestionLogs.length})
                      </>
                    )}
                  </button>
                }
              >
                {isLogsOpen && (
                  <div className="space-y-2 pt-2">
                    {ingestionLogs.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#64748B]">
                        No acquisition audit logs found for this instrument.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-mono-num">
                          <thead>
                            <tr className="border-b border-[#E5E7EB] text-[#64748B] bg-[#F0FDF4]">
                              <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                              <th className="py-2.5 px-3 font-semibold">Provider</th>
                              <th className="py-2.5 px-3 font-semibold">Requested Window</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Inserted</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Skipped</th>
                              <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Duration</th>
                              <th className="py-2.5 px-3 font-semibold text-center">Detail</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E7EB] text-[#17211B]">
                            {ingestionLogs.map((log) => (
                              <tr key={log.id} className="hover:bg-[#F8FAF9]">
                                <td className="py-2.5 px-3 text-[#64748B]">
                                  {new Date(log.created_at).toLocaleString()}
                                </td>
                                <td className="py-2.5 px-3 font-medium">{log.provider}</td>
                                <td className="py-2.5 px-3 text-[#64748B]">
                                  {new Date(log.requested_start).toLocaleDateString()} → {new Date(log.requested_end).toLocaleDateString()}
                                </td>
                                <td className="py-2.5 px-3 text-right text-[#15803D] font-bold">{log.rows_inserted}</td>
                                <td className="py-2.5 px-3 text-right text-[#14532D]">{log.rows_skipped}</td>
                                <td className="py-2.5 px-3 text-center">
                                  <Badge variant={log.status === 'COMPLETED' ? 'success' : 'warning'} className="text-[10px]">
                                    {log.status}
                                  </Badge>
                                </td>
                                <td className="py-2.5 px-3 text-right text-[#64748B]">{log.duration_ms} ms</td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    onClick={() => setSelectedLog(log)}
                                    className="p-1 text-[#14532D] hover:text-[#166534]"
                                  >
                                    <Activity className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </>
          ) : (
            <Card>
              <div className="py-16 text-center text-xs text-[#64748B]">
                <Database className="h-10 w-10 mx-auto mb-3 opacity-40 text-[#14532D]" />
                <span className="text-sm font-semibold text-[#17211B]">No Instrument Selected</span>
                <p className="mt-1">Select an instrument from the left master list or add a new one.</p>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Add Instrument Modal */}
      <AddInstrumentModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdded={(newInst) => {
          setSelectedInstrument(newInst);
          loadInstrumentsList();
        }}
      />

      {/* Ingestion Detail Audit Modal */}
      <IngestionDetailModal log={selectedLog} onClose={() => setSelectedLog(null)} />

      {/* Quality Issues Slide-over Drawer */}
      <QualityIssuesDrawer
        isOpen={isQualityDrawerOpen}
        onClose={() => setIsQualityDrawerOpen(false)}
        report={qualityReport}
      />
    </PageContainer>
  );
};

