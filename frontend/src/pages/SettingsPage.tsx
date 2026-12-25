import React, { useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer';
import { Tabs } from '../components/ui/Tabs';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { DEFAULT_SYMBOLS, dataSourceOf } from '../lib/realLifeEngine';
import { Server, Sparkles, ShieldCheck, Sliders } from 'lucide-react';


const settingsTabs = [
  { id: 'application', label: 'Application' },
  { id: 'providers', label: 'Data Providers' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'security', label: 'Security' },
  { id: 'system', label: 'System' },
];

export const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('application');
  const live = DEFAULT_SYMBOLS.some((s) => dataSourceOf(s) === 'live');

  return (
    <PageContainer
      eyebrow="System Administration"
      title="System Settings & Configuration"
      description="How this app gets its data, runs its calculations and uses AI."
    >
      {/* Category Selection Tabs (12 columns) */}
      <div className="col-span-12">
        <Tabs tabs={settingsTabs} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* Tab 1: Application Settings */}
      {activeTab === 'application' && (
        <>
          <div className="col-span-12 lg:col-span-6">
            <Card title="Workstation Environment" subtitle="Global application identification parameters.">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Platform Name</label>
                  <Input value="Quant Research Dashboard" disabled />
                </div>
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Version</label>
                  <Input value="v1.1.0" disabled />
                </div>
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Default Asset Class View</label>
                  <Input value="EQUITY (Stocks & ETFs)" disabled />
                </div>
              </div>
            </Card>
          </div>

          <div className="col-span-12 lg:col-span-6">
            <Card title="Timezone & Market Hours" subtitle="Timestamps and market close settings.">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Display Timezone</label>
                  <Input value="UTC / Local Market Time" disabled />
                </div>
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Numeric Precision Format</label>
                  <Input value="Tabular Monospace (2 Decimal Places)" disabled />
                </div>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Tab 2: Data Providers */}
      {activeTab === 'providers' && (
        <div className="col-span-12 space-y-6">
          <Card title="Active Market Data Provider" subtitle="Where the prices come from.">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Primary Provider</label>
                  <Input value="Yahoo Finance" disabled icon={<Sliders className="w-3.5 h-3.5" />} />
                </div>
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Supported Capabilities</label>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Badge variant="success">Historical: Supported</Badge>
                    <Badge variant="success">Latest Available: Supported</Badge>
                    <Badge variant="outline">Intraday: Disabled</Badge>
                    <Badge variant="outline">Streaming: Disabled</Badge>
                    <Badge variant="warning">Mode: Delayed EOD</Badge>
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Provider Architecture</label>
                  <div className="p-2.5 rounded bg-[#F8FAF9] border border-[#E5E7EB] text-xs text-[#64748B] space-y-1">
                    <div className="text-[#17211B] font-semibold">Server function with a short cache</div>
                    <div>The browser asks /api/market, which fetches daily prices and caches them for ten minutes.</div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-mono-num text-[#64748B] mb-1">Connection State</label>
                  <div className="p-2 rounded bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex items-center justify-between">
                    <span>{live ? 'Real prices loaded' : 'Using simulated sample data'}</span>
                    <Badge variant={live ? 'success' : 'warning'}>{live ? 'OK' : 'SAMPLE'}</Badge>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Market Data Acquisition & Freshness Settings" subtitle="System-wide defaults for frequency, calendar scheduling, and polling.">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-mono-num text-[#64748B]">Default Frequency</label>
                <select disabled className="w-full px-3 py-2 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-xs text-[#17211B] opacity-80">
                  <option value="DAILY">DAILY (1-Day Bars)</option>
                  <option value="HOURLY" disabled>HOURLY (Disabled)</option>
                  <option value="MINUTE" disabled>MINUTE (Disabled)</option>
                </select>
                <p className="text-[10px] text-[#64748B]">Intraday frequencies reserved for future high-granularity feeds.</p>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-mono-num text-[#64748B]">Freshness Policy</label>
                <select disabled className="w-full px-3 py-2 bg-[#F8FAF9] border border-[#CBD5E1] rounded text-xs text-[#17211B] opacity-80">
                  <option value="CALENDAR_AWARE">Calendar-Aware (Equity & Crypto Calendars)</option>
                </select>
                <p className="text-[10px] text-[#64748B]">Prevents false stale warnings during market weekends and holidays.</p>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-mono-num text-[#64748B]">Auto-Refresh Polling</label>
                <div className="p-2 rounded bg-[#F8FAF9] border border-[#E5E7EB] text-xs text-[#64748B] flex items-center justify-between">
                  <span>Disabled (Manual Refresh)</span>
                  <Badge variant="outline">INACTIVE</Badge>
                </div>
                <p className="text-[10px] text-[#64748B]">Aggressive background polling is disabled to conserve resources and avoid rate limits.</p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 3: Appearance */}
      {activeTab === 'appearance' && (
        <div className="col-span-12">
          <Card title="Theme & Visual Palette" subtitle="Institutional quant workstation forest green light theme.">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded bg-[#F0FDF4] border border-[#14532D] flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#17211B]">Forest Green Light</div>
                  <div className="text-[10px] text-[#14532D] font-mono-num mt-0.5">Primary (#14532D)</div>
                </div>
                <Badge variant="success">Active</Badge>
              </div>
              <div className="p-4 rounded bg-[#F8FAF9] border border-[#CBD5E1] opacity-50 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#64748B]">High Contrast Light</div>
                  <div className="text-[10px] text-[#64748B] font-mono-num mt-0.5">Option</div>
                </div>
                <Badge variant="outline">Disabled</Badge>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 5: Security */}
      {activeTab === 'security' && (
        <div className="col-span-12">
          <Card title="Authentication & Security Architecture">
            <div className="flex items-center gap-3 p-4 rounded bg-[#F8FAF9] border border-[#E5E7EB] text-xs text-[#64748B]">
              <ShieldCheck className="w-5 h-5 text-[#14532D]" />
              <div>
                <strong className="text-[#17211B] font-semibold">No accounts, no stored personal data</strong>
                <p className="mt-0.5">Portfolios are saved only in this browser. The AI key stays on the server and is never sent to the browser.</p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 6: System */}
      {activeTab === 'system' && (
        <div className="col-span-12">
          <Card title="Services">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-mono-num text-[#64748B] mb-1">AI service</label>
                <Input value="/api/ai (Google Gemini)" disabled icon={<Sparkles className="w-3.5 h-3.5" />} />
              </div>
              <div>
                <label className="block text-xs font-mono-num text-[#64748B] mb-1">Market data service</label>
                <Input value="/api/market (Yahoo Finance)" disabled icon={<Server className="w-3.5 h-3.5" />} />
              </div>
            </div>
          </Card>
        </div>
      )}
    </PageContainer>
  );
};
