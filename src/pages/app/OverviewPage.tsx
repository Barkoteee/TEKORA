import React from 'react';
import { ArrowRight, Globe, Plus, RefreshCw } from 'lucide-react';
import {
  Finding,
  NotificationItem,
  ScanResult,
  Website,
} from '../../shared/types.ts';
import { PostureIndicator, SeverityIndicator } from '../../components/TekoraBrand.tsx';

export interface DashboardData {
  metrics: {
    websitesMonitored: number;
    criticalFindings: number;
    warnings: number;
    healthyWebsites: number;
  };
  websites: Website[];
  recentFindings: Finding[];
  recentScans: ScanResult[];
  latestNotifications: NotificationItem[];
  unreadNotifications: number;
}

interface OverviewPageProps {
  data: DashboardData | null;
  loading: boolean;
  onRefresh: () => void;
  navigate: (to: string) => void;
}

export function OverviewPage({ data, loading, onRefresh, navigate }: OverviewPageProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-24 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
        <div className="h-64 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      </div>
    );
  }

  const metrics = data?.metrics ?? {
    websitesMonitored: 0,
    criticalFindings: 0,
    warnings: 0,
    healthyWebsites: 0,
  };

  const hasWebsites = (data?.websites?.length || 0) > 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Overview</h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Security posture across your agency’s monitored websites.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-[10px] bg-[#181B22] border border-white/12 hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Unified 4-Cell Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
        <div className="p-3.5 sm:p-5 border-b border-r lg:border-b-0 border-white/10">
          <p className="text-[11px] sm:text-xs font-medium text-[#8D929C]">Websites monitored</p>
          <p className="mt-1.5 sm:mt-2 font-display font-bold text-2xl sm:text-3xl text-white tabular-nums">
            {metrics.websitesMonitored}
          </p>
        </div>
        <div className="p-3.5 sm:p-5 border-b lg:border-b-0 lg:border-r border-white/10">
          <p className="text-[11px] sm:text-xs font-medium text-[#8D929C]">Critical findings</p>
          <p
            className={`mt-1.5 sm:mt-2 font-display font-bold text-2xl sm:text-3xl tabular-nums ${
              metrics.criticalFindings > 0 ? 'text-[#F87171]' : 'text-white'
            }`}
          >
            {metrics.criticalFindings}
          </p>
        </div>
        <div className="p-3.5 sm:p-5 border-r border-white/10">
          <p className="text-[11px] sm:text-xs font-medium text-[#8D929C]">Warnings</p>
          <p
            className={`mt-1.5 sm:mt-2 font-display font-bold text-2xl sm:text-3xl tabular-nums ${
              metrics.warnings > 0 ? 'text-[#FBBF24]' : 'text-white'
            }`}
          >
            {metrics.warnings}
          </p>
        </div>
        <div className="p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-[#8D929C]">Healthy websites</p>
          <p className="mt-1.5 sm:mt-2 font-display font-bold text-2xl sm:text-3xl text-[#34D399] tabular-nums">
            {metrics.healthyWebsites}
          </p>
        </div>
      </div>

      {!hasWebsites ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[14px] p-6 sm:p-10 text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-[12px] bg-[#1B1E26] border border-[#F47B20]/30 text-[#F47B20] flex items-center justify-center mx-auto mb-4">
            <Globe className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-lg sm:text-xl text-white">
            No websites monitored yet
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-[#9CA3AF] max-w-md mx-auto leading-relaxed">
            Register an authorized website to run a live passive security assessment covering HTTPS,
            TLS certificates, HTTP headers, DNS records, and public exposures.
          </p>
          <button
            type="button"
            onClick={() => navigate('/app/websites?add=1')}
            className="mt-5 sm:mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Your First Website</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {/* Website Portfolio Overview */}
          <div className="lg:col-span-8 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-white">
                Website portfolio overview
              </h2>
              <button
                type="button"
                onClick={() => navigate('/app/websites')}
                className="text-xs font-medium text-[#FFA756] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-white/8">
              {data?.websites.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => navigate(`/app/websites/${w.id}`)}
                  className="w-full text-left p-4 hover:bg-white/[0.03] active:bg-white/[0.04] cursor-pointer space-y-2"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-white truncate">{w.name}</p>
                      <p className="text-xs font-mono text-[#8D929C] truncate">{w.url}</p>
                    </div>
                    <PostureIndicator posture={w.posture} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#8D929C] tabular-nums">
                    <span className="truncate pr-2">{w.clientName || 'No client'}</span>
                    <span className="shrink-0 font-mono">
                      {w.criticalCount + w.highCount + w.warningCount} issues ·{' '}
                      {w.lastScanAt ? new Date(w.lastScanAt).toLocaleDateString() : 'Pending'}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E1015] text-xs font-medium text-[#8D929C]">
                    <th className="py-3 px-5">Website</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Issues</th>
                    <th className="py-3 px-5 text-right">Last Scan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-sm">
                  {data?.websites.map((w) => (
                    <tr
                      key={w.id}
                      onClick={() => navigate(`/app/websites/${w.id}`)}
                      className="hover:bg-white/[0.03] cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-white">{w.name}</div>
                        <div className="text-xs font-mono text-[#8D929C]">{w.url}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#A1A5AE]">
                        {w.clientName || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <PostureIndicator posture={w.posture} />
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-xs font-mono text-white">
                        {w.criticalCount + w.highCount + w.warningCount}
                      </td>
                      <td className="py-3.5 px-5 text-right text-xs text-[#8D929C] tabular-nums">
                        {w.lastScanAt ? new Date(w.lastScanAt).toLocaleDateString() : 'Pending'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Website Security Status & Notifications */}
          <div className="lg:col-span-4 min-w-0 space-y-5 sm:space-y-6">
            <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6">
              <h2 className="font-display font-semibold text-base text-white">
                Website security status
              </h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#A1A5AE]">Healthy</span>
                  <span className="font-mono font-semibold text-[#34D399] tabular-nums">
                    {data?.websites.filter((w) => w.posture === 'Healthy').length || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#A1A5AE]">Needs Attention</span>
                  <span className="font-mono font-semibold text-[#FBBF24] tabular-nums">
                    {data?.websites.filter((w) => w.posture === 'Warning').length || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#A1A5AE]">Critical Risk / Failed</span>
                  <span className="font-mono font-semibold text-[#F87171] tabular-nums">
                    {data?.websites.filter(
                      (w) => w.posture === 'Critical' || w.posture === 'Failed'
                    ).length || 0}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display font-semibold text-base text-white">
                  Latest notifications
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/app/notifications')}
                  className="text-xs font-medium text-[#FFA756] hover:underline cursor-pointer"
                >
                  All alerts
                </button>
              </div>
              {data?.latestNotifications.length === 0 ? (
                <p className="text-xs text-[#8D929C]">No alerts recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {data?.latestNotifications.slice(0, 4).map((n) => (
                    <div key={n.id} className="pb-3 border-b border-white/8 last:border-0 last:pb-0">
                      <p className="text-xs font-medium text-white">{n.title}</p>
                      <p className="mt-0.5 text-xs text-[#8D929C] line-clamp-2">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Security Findings */}
          <div className="lg:col-span-7 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-semibold text-base text-white">
                Recent security findings
              </h2>
              <button
                type="button"
                onClick={() => navigate('/app/findings')}
                className="text-xs font-medium text-[#FFA756] hover:underline cursor-pointer"
              >
                All findings
              </button>
            </div>
            {data?.recentFindings.length === 0 ? (
              <p className="text-sm text-[#8D929C]">
                No open findings across your monitored websites.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {data?.recentFindings.map((f) => (
                  <div
                    key={f.id}
                    onClick={() => navigate('/app/findings')}
                    className="py-3.5 flex items-start justify-between gap-3 sm:gap-4 hover:bg-white/[0.03] px-2 -mx-2 rounded-lg cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{f.title}</p>
                      <p className="mt-0.5 text-xs text-[#8D929C] truncate">
                        {f.websiteName} · {new Date(f.detectedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <SeverityIndicator severity={f.severity} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Monitoring Activity */}
          <div className="lg:col-span-5 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-semibold text-base text-white">
                Recent monitoring activity
              </h2>
              <button
                type="button"
                onClick={() => navigate('/app/monitoring')}
                className="text-xs font-medium text-[#FFA756] hover:underline cursor-pointer"
              >
                Scan log
              </button>
            </div>
            {data?.recentScans.length === 0 ? (
              <p className="text-sm text-[#8D929C]">No scans have run yet.</p>
            ) : (
              <div className="divide-y divide-white/8">
                {data?.recentScans.slice(0, 5).map((s) => {
                  const site = data.websites.find((w) => w.id === s.websiteId);
                  return (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-white truncate">
                          {site?.name || s.websiteId}
                        </p>
                        <p className="text-[#8D929C] tabular-nums truncate">
                          {s.trigger} · {new Date(s.completedAt).toLocaleString()}
                        </p>
                      </div>
                      <PostureIndicator posture={s.posture} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
