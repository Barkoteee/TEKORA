import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Info,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import { useAuth } from '../../client/AuthContext.tsx';
import {
  Finding,
  MonitoringFrequency,
  ScanResult,
  SecurityPosture,
  Website,
} from '../../shared/types.ts';
import {
  FindingStatusLabel,
  PostureIndicator,
  SeverityIndicator,
} from '../../components/TekoraBrand.tsx';

interface WebsitesPageProps {
  openAddInitially?: boolean;
  onDataChanged: () => void;
  navigate: (to: string) => void;
}

const FREQ_LABELS: Record<MonitoringFrequency, string> = {
  hourly: 'Hourly',
  every_6h: 'Every 6 hours',
  daily: 'Daily',
  weekly: 'Weekly',
};

export function WebsitesPage({
  openAddInitially,
  onDataChanged,
  navigate,
}: WebsitesPageProps) {
  const { plan, membership } = useAuth();
  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | SecurityPosture>('All');
  const [groupByClient, setGroupByClient] = useState(false);

  const [showAdd, setShowAdd] = useState(Boolean(openAddInitially));
  const [editingSite, setEditingSite] = useState<Website | null>(null);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  // Form states
  const [formName, setFormName] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formClient, setFormClient] = useState('');
  const [formFreq, setFormFreq] = useState<MonitoringFrequency>('daily');
  const [formAuthConfirm, setFormAuthConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadWebsites = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ websites: Website[] }>('/api/websites');
      setWebsites(res.websites);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to load websites.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWebsites();
  }, []);

  useEffect(() => {
    if (openAddInitially) setShowAdd(true);
  }, [openAddInitially]);

  const filtered = useMemo(() => {
    return websites.filter((w) => {
      if (statusFilter !== 'All' && w.posture !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          w.name.toLowerCase().includes(q) ||
          w.url.toLowerCase().includes(q) ||
          (w.clientName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [websites, statusFilter, search]);

  const grouped = useMemo(() => {
    if (!groupByClient) return [{ client: 'All Websites', items: filtered }];
    const map = new Map<string, Website[]>();
    for (const w of filtered) {
      const key = w.clientName || 'Unassigned Client';
      const arr = map.get(key) || [];
      arr.push(w);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([client, items]) => ({ client, items }));
  }, [filtered, groupByClient]);

  const handleAddWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/websites', {
        method: 'POST',
        body: JSON.stringify({
          name: formName,
          url: formUrl,
          clientName: formClient || undefined,
          frequency: formFreq,
          authorizationConfirmed: formAuthConfirm,
          runInitialScan: true,
        }),
      });
      setShowAdd(false);
      setFormName('');
      setFormUrl('');
      setFormClient('');
      setFormAuthConfirm(false);
      await loadWebsites();
      onDataChanged();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to add website.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSite) return;
    setActionError('');
    setSubmitting(true);
    try {
      await apiRequest(`/api/websites/${editingSite.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: formName,
          clientName: formClient,
          frequency: formFreq,
        }),
      });
      setEditingSite(null);
      await loadWebsites();
      onDataChanged();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update website.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (w: Website) => {
    setActionError('');
    try {
      await apiRequest(`/api/websites/${w.id}`, { method: 'DELETE' });
      await loadWebsites();
      onDataChanged();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to remove website.');
    }
  };

  const handleScanNow = async (w: Website) => {
    setActionError('');
    setScanningId(w.id);
    try {
      await apiRequest(`/api/websites/${w.id}/scan`, { method: 'POST' });
      await loadWebsites();
      onDataChanged();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to scan website.');
    } finally {
      setScanningId(null);
    }
  };

  const openEditModal = (w: Website) => {
    setFormName(w.name);
    setFormClient(w.clientName || '');
    setFormFreq(w.frequency);
    setActionError('');
    setEditingSite(w);
  };

  const canDelete = membership?.role === 'Owner' || membership?.role === 'Admin';
  const allowedFreqs = plan?.allowedFrequencies || ['daily', 'weekly'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Websites</h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Manage monitored websites, client groupings, and scan schedules ({websites.length} /{' '}
            {plan?.maxWebsites ?? 1} used).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActionError('');
            setFormName('');
            setFormUrl('');
            setFormClient('');
            setFormFreq(allowedFreqs.includes('daily') ? 'daily' : allowedFreqs[0]);
            setFormAuthConfirm(false);
            setShowAdd(true);
          }}
          className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer self-start whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Website</span>
        </button>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="cursor-pointer text-[#FCA5A5] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8D929C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by website name, URL, or client..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#0E1015] border border-white/10 rounded-[10px] max-w-full overflow-x-auto">
            {(['All', 'Healthy', 'Warning', 'Critical'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === st
                    ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
                    : 'text-[#9CA3AF] hover:text-white border border-transparent'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setGroupByClient((v) => !v)}
            className={`min-h-[36px] px-3 py-1.5 rounded-[10px] border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              groupByClient
                ? 'border-[#F47B20]/40 bg-[#F47B20]/15 text-[#FFA756]'
                : 'border-white/12 bg-[#181B22] text-[#D4D7DF] hover:border-white/25 hover:text-white'
            }`}
          >
            Group by client
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-48 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-10 text-center">
          <p className="text-sm text-[#9CA3AF]">
            {websites.length === 0
              ? 'No websites registered yet. Click Add Website to begin monitoring.'
              : 'No websites match your current search or filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <div
              key={group.client}
              className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden"
            >
              {groupByClient && (
                <div className="px-4 sm:px-6 py-3 bg-[#0E1015] border-b border-white/10 text-xs font-semibold text-white">
                  {group.client} · {group.items.length} site(s)
                </div>
              )}

              {/* Mobile Website Cards */}
              <div className="md:hidden divide-y divide-white/8">
                {group.items.map((w) => (
                  <div key={w.id} className="p-4 space-y-3">
                    <div
                      onClick={() => navigate(`/app/websites/${w.id}`)}
                      className="flex items-start justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-sm text-white truncate">{w.name}</div>
                        <div className="text-xs font-mono text-[#8D929C] truncate">{w.url}</div>
                      </div>
                      <PostureIndicator posture={w.posture} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] tabular-nums">
                      <span>
                        {w.clientName || 'No client'} · {FREQ_LABELS[w.frequency]}
                      </span>
                      <span className="font-mono">
                        {w.criticalCount + w.highCount + w.warningCount} issues ·{' '}
                        {w.lastScanAt ? new Date(w.lastScanAt).toLocaleDateString() : 'Never'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/app/websites/${w.id}`)}
                        className="text-xs font-medium text-[#FFA756] hover:underline cursor-pointer"
                      >
                        View details →
                      </button>
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={scanningId === w.id}
                          onClick={() => handleScanNow(w)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#181B22] border border-white/12 hover:border-[#F47B20]/50 text-xs font-medium text-[#E5E7EB] cursor-pointer disabled:opacity-50"
                        >
                          <Play className="w-3 h-3 text-[#F47B20]" />
                          <span>{scanningId === w.id ? 'Scanning...' : 'Scan'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(w)}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[8px] bg-[#181B22] border border-white/12 text-[#9CA3AF] hover:text-white hover:border-white/25 cursor-pointer"
                          aria-label="Edit website"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(w)}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[8px] bg-[#181B22] border border-white/12 text-[#9CA3AF] hover:text-[#FCA5A5] hover:border-[#D94B4B]/40 cursor-pointer"
                            aria-label="Delete website"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#0E1015] text-xs font-medium text-[#8D929C]">
                      <th className="py-3 px-5">Website</th>
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4">Posture</th>
                      <th className="py-3 px-4">Frequency</th>
                      <th className="py-3 px-4 text-right">Issues</th>
                      <th className="py-3 px-4 text-right">Last Scan</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-sm">
                    {group.items.map((w) => (
                      <tr key={w.id} className="hover:bg-white/[0.03] transition-colors">
                        <td
                          className="py-3.5 px-5 cursor-pointer"
                          onClick={() => navigate(`/app/websites/${w.id}`)}
                        >
                          <div className="font-medium text-white hover:text-[#FFA756] transition-colors">
                            {w.name}
                          </div>
                          <div className="text-xs font-mono text-[#8D929C]">{w.url}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#A1A5AE]">
                          {w.clientName || '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          <PostureIndicator posture={w.posture} />
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#A1A5AE]">
                          {FREQ_LABELS[w.frequency]}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-[#D4D7DF] tabular-nums">
                          {w.criticalCount + w.highCount + w.warningCount}
                        </td>
                        <td className="py-3.5 px-4 text-right text-xs text-[#8D929C] tabular-nums">
                          {w.lastScanAt ? new Date(w.lastScanAt).toLocaleString() : 'Never'}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={scanningId === w.id}
                              onClick={() => handleScanNow(w)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-[#181B22] border border-white/12 hover:border-[#F47B20]/50 text-xs font-medium text-[#E5E7EB] cursor-pointer disabled:opacity-50"
                            >
                              <Play className="w-3 h-3 text-[#F47B20]" />
                              <span>{scanningId === w.id ? 'Scanning...' : 'Scan'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(w)}
                              className="p-1.5 rounded-[8px] bg-[#181B22] border border-white/12 text-[#9CA3AF] hover:text-white hover:border-white/25 cursor-pointer"
                              aria-label="Edit website"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(w)}
                                className="p-1.5 rounded-[8px] bg-[#181B22] border border-white/12 text-[#9CA3AF] hover:text-[#FCA5A5] hover:border-[#D94B4B]/40 cursor-pointer"
                                aria-label="Delete website"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Website Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-[#13151B] border border-white/15 rounded-[14px] max-w-lg w-full p-4 sm:p-6 shadow-2xl my-auto">
            <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-white/10">
              <h2 className="font-display font-bold text-base sm:text-lg text-white">
                Add Authorized Website
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddWebsite} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                  Website name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Acme Client Portal"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                  Website URL
                </label>
                <input
                  type="text"
                  required
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm font-mono text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                />
                <p className="mt-1 text-[11px] text-[#8D929C]">
                  Public HTTP/HTTPS domains only. Private/internal networks are blocked.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                    Client name (optional)
                  </label>
                  <input
                    type="text"
                    value={formClient}
                    onChange={(e) => setFormClient(e.target.value)}
                    placeholder="Acme Corp"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                    Monitoring frequency
                  </label>
                  <select
                    value={formFreq}
                    onChange={(e) => setFormFreq(e.target.value as MonitoringFrequency)}
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
                  >
                    {(['hourly', 'every_6h', 'daily', 'weekly'] as MonitoringFrequency[]).map(
                      (f) => (
                        <option key={f} value={f} disabled={!allowedFreqs.includes(f)}>
                          {FREQ_LABELS[f]} {!allowedFreqs.includes(f) ? '(Upgrade required)' : ''}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-[10px] bg-[#0E1015] border border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={formAuthConfirm}
                  onChange={(e) => setFormAuthConfirm(e.target.checked)}
                  className="mt-0.5 accent-[#F47B20]"
                />
                <span className="text-xs text-[#D4D7DF] leading-relaxed">
                  I confirm that I own this website or have explicit authorization from the domain
                  owner to perform automated passive security monitoring.
                </span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-[10px] bg-[#181B22] border border-white/12 hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting ? 'Registering & Scanning...' : 'Register & Run Initial Scan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Website Modal */}
      {editingSite && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-4">
          <div className="bg-[#13151B] border border-white/15 rounded-[14px] max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <h2 className="font-display font-bold text-lg text-white">Edit Website</h2>
              <button
                type="button"
                onClick={() => setEditingSite(null)}
                className="p-1 text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleEditSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                  Website name
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                  Client name
                </label>
                <input
                  type="text"
                  value={formClient}
                  onChange={(e) => setFormClient(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                  Monitoring frequency
                </label>
                <select
                  value={formFreq}
                  onChange={(e) => setFormFreq(e.target.value as MonitoringFrequency)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
                >
                  {(['hourly', 'every_6h', 'daily', 'weekly'] as MonitoringFrequency[]).map((f) => (
                    <option key={f} value={f} disabled={!allowedFreqs.includes(f)}>
                      {FREQ_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingSite(null)}
                  className="px-4 py-2 rounded-[10px] bg-[#181B22] border border-white/12 hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function WebsiteDetailPage({
  websiteId,
  onDataChanged,
  navigate,
}: {
  websiteId: string;
  onDataChanged: () => void;
  navigate: (to: string) => void;
}) {
  const { plan, membership } = useAuth();
  const [website, setWebsite] = useState<Website | null>(null);
  const [latestScan, setLatestScan] = useState<ScanResult | null>(null);
  const [scans, setScans] = useState<ScanResult[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [tab, setTab] = useState<'checks' | 'findings' | 'history' | 'settings'>('checks');
  const [error, setError] = useState('');

  // Settings form
  const [editName, setEditName] = useState('');
  const [editClient, setEditClient] = useState('');
  const [editFreq, setEditFreq] = useState<MonitoringFrequency>('daily');
  const [editActive, setEditActive] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        website: Website;
        latestScan: ScanResult | null;
        scans: ScanResult[];
        findings: Finding[];
      }>(`/api/websites/${websiteId}`);
      setWebsite(res.website);
      setLatestScan(res.latestScan);
      setScans(res.scans);
      setFindings(res.findings);
      setEditName(res.website.name);
      setEditClient(res.website.clientName || '');
      setEditFreq(res.website.frequency);
      setEditActive(res.website.isActive);
    } catch (err: any) {
      setError(err?.message || 'Unable to load website details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [websiteId]);

  const handleManualScan = async () => {
    setScanning(true);
    setError('');
    try {
      await apiRequest(`/api/websites/${websiteId}/scan`, { method: 'POST' });
      await loadDetail();
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError('');
    try {
      await apiRequest(`/api/websites/${websiteId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          clientName: editClient,
          frequency: editFreq,
          isActive: editActive,
        }),
      });
      await loadDetail();
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to update website settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDelete = async () => {
    try {
      await apiRequest(`/api/websites/${websiteId}`, { method: 'DELETE' });
      onDataChanged();
      navigate('/app/websites');
    } catch (err: any) {
      setError(err?.message || 'Unable to delete website.');
    }
  };

  if (loading && !website) {
    return (
      <div className="h-64 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
    );
  }

  if (!website) {
    return (
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-8 text-center">
        <p className="text-sm text-[#FCA5A5]">{error || 'Website not found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/app/websites')}
          className="mt-4 text-xs font-medium text-[#FFA756] hover:underline cursor-pointer"
        >
          Back to Websites
        </button>
      </div>
    );
  }

  const allowedFreqs = plan?.allowedFrequencies || ['daily', 'weekly'];

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => navigate('/app/websites')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] hover:text-white mb-4 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Websites</span>
        </button>

        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <h1 className="font-display font-bold text-xl sm:text-2xl text-white break-words">
                {website.name}
              </h1>
              <PostureIndicator posture={website.posture} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8D929C]">
              <a
                href={website.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[#A1A5AE] hover:text-[#FFA756] inline-flex items-center gap-1 break-all"
              >
                <span>{website.url}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              {website.clientName && (
                <>
                  <span>·</span>
                  <span>Client: {website.clientName}</span>
                </>
              )}
              <span>·</span>
              <span>Schedule: {FREQ_LABELS[website.frequency]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleManualScan}
              disabled={scanning}
              className="min-h-[42px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{scanning ? 'Scanning Target...' : 'Run Scan Now'}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
        <div className="p-3.5 sm:p-4 border-b border-r md:border-b-0 border-white/10">
          <p className="text-xs text-[#8D929C]">Last scan</p>
          <p className="mt-1 text-xs font-mono font-medium text-white tabular-nums">
            {website.lastScanAt ? new Date(website.lastScanAt).toLocaleString() : 'Pending'}
          </p>
        </div>
        <div className="p-3.5 sm:p-4 border-b md:border-b-0 md:border-r border-white/10">
          <p className="text-xs text-[#8D929C]">Next scheduled scan</p>
          <p className="mt-1 text-xs font-mono font-medium text-white tabular-nums">
            {website.isActive ? new Date(website.nextScanAt).toLocaleString() : 'Paused'}
          </p>
        </div>
        <div className="p-3.5 sm:p-4 border-b border-r md:border-b-0 border-white/10">
          <p className="text-xs text-[#8D929C]">Critical / High</p>
          <p className="mt-1 font-display font-bold text-xl text-[#F87171] tabular-nums">
            {website.criticalCount + website.highCount}
          </p>
        </div>
        <div className="p-3.5 sm:p-4 border-b md:border-b-0 md:border-r border-white/10">
          <p className="text-xs text-[#8D929C]">Warnings</p>
          <p className="mt-1 font-display font-bold text-xl text-[#FBBF24] tabular-nums">
            {website.warningCount}
          </p>
        </div>
        <div className="col-span-2 md:col-span-1 p-3.5 sm:p-4">
          <p className="text-xs text-[#8D929C]">Passed checks</p>
          <p className="mt-1 font-display font-bold text-xl text-[#34D399] tabular-nums">
            {website.passedCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#13151B] border border-white/10 rounded-[10px] max-w-full overflow-x-auto">
        {(
          [
            ['checks', 'Security Checks'],
            ['findings', `Findings (${findings.length})`],
            ['history', `Scan History (${scans.length})`],
            ['settings', 'Website Settings'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              tab === id
                ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
                : 'text-[#9CA3AF] hover:text-white border border-transparent'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'checks' && (
        <div className="space-y-4">
          {!latestScan ? (
            <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-6 sm:p-8 text-center text-sm text-[#9CA3AF]">
              No completed scan data yet. Click Run Scan Now to inspect this website.
            </div>
          ) : latestScan.status === 'failed' ? (
            <div className="bg-[#13151B] border border-[#D94B4B]/30 rounded-[12px] p-4 sm:p-6">
              <div className="flex items-start gap-3 text-[#FCA5A5]">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#F87171]" />
                <div>
                  <h3 className="font-display font-semibold text-base text-white">
                    Latest Scan Failed
                  </h3>
                  <p className="mt-1 text-sm text-[#FCA5A5]">{latestScan.errorMessage}</p>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {latestScan.categories.map((cat) => (
                  <div
                    key={cat.category}
                    className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                      <h3 className="font-display font-semibold text-base text-white">
                        {cat.title}
                      </h3>
                      <span className="text-xs text-[#8D929C] tabular-nums">
                        {cat.passedCount} passed · {cat.issueCount} issue(s)
                        {cat.inconclusiveCount ? ` · ${cat.inconclusiveCount} incomplete` : ''}
                        {cat.notApplicableCount ? ` · ${cat.notApplicableCount} n/a` : ''}
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      {cat.items.map((item) => (
                        <div key={item.key} className="text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-white">{item.label}</span>
                            {item.status === 'pass' && (
                              <span className="text-[#34D399] font-medium inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Pass
                              </span>
                            )}
                            {item.status === 'warning' && (
                              <span className="text-[#FBBF24] font-medium">Warning</span>
                            )}
                            {item.status === 'fail' && (
                              <span className="text-[#F87171] font-medium">Fail</span>
                            )}
                            {item.status === 'inconclusive' && (
                              <span className="text-[#FBBF24] font-medium">Could Not Complete</span>
                            )}
                            {item.status === 'not_applicable' && (
                              <span className="text-[#8D929C] font-medium">Not Applicable</span>
                            )}
                            {item.status === 'info' && (
                              <span className="text-[#8D929C] font-medium inline-flex items-center gap-1">
                                <Info className="w-3.5 h-3.5" />
                                Info
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[#A1A5AE]">{item.summary}</p>
                          {item.detectionMethod && (
                            <p className="mt-0.5 text-[11px] font-mono text-[#8D929C]">
                              Method: {item.detectionMethod}
                            </p>
                          )}
                          <p className="mt-1 font-mono text-[11px] text-[#8D929C] break-all">
                            {item.evidence}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-[#0E1015] border border-white/10 rounded-[12px] p-4 text-xs text-[#8D929C]">
                Coverage Notice: Passive checks observe public HTTP responses, TLS certificates, DNS
                records, and common exposures. Passing passive checks does not guarantee freedom
                from authenticated or application-logic vulnerabilities.
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'findings' && (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
          {findings.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#9CA3AF]">
              No passive security findings recorded for this website.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {findings.map((f) => (
                <div key={f.id} className="p-4 sm:p-6 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                    <div className="flex items-center gap-2.5 sm:gap-3">
                      <SeverityIndicator severity={f.severity} />
                      <span className="text-white/25">·</span>
                      <FindingStatusLabel status={f.status} />
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/app/findings')}
                      className="text-xs font-medium text-[#FFA756] hover:underline cursor-pointer"
                    >
                      Manage in Findings →
                    </button>
                  </div>
                  <h4 className="font-display font-semibold text-base text-white">{f.title}</h4>
                  <p className="text-xs sm:text-sm text-[#A1A5AE]">{f.whatDetected}</p>
                  <pre className="p-3 sm:p-3.5 rounded-[10px] bg-[#0B0C0F] border border-white/10 text-xs font-mono text-[#E5E7EB] whitespace-pre-wrap break-all overflow-x-auto">
                    {f.evidence}
                  </pre>
                  <p className="text-xs text-[#A1A5AE]">
                    <span className="font-semibold text-white">Remediation: </span>
                    {f.remediation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
          {/* Mobile Scan History Cards */}
          <div className="md:hidden divide-y divide-white/8">
            {scans.map((s) => (
              <div key={s.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-white tabular-nums">
                      {new Date(s.startedAt).toLocaleString()}
                    </p>
                    <p className="capitalize text-[#8D929C] mt-0.5">
                      {s.trigger} · HTTP {s.httpStatusCode ?? '—'} · {s.durationMs}ms
                    </p>
                  </div>
                  <PostureIndicator posture={s.posture} />
                </div>
                <p className="text-[#A1A5AE]">
                  {s.errorMessage || s.changesDetected[0] || 'Completed'}
                </p>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-[#0E1015] text-xs font-medium text-[#8D929C]">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Trigger</th>
                  <th className="py-3 px-4">Posture</th>
                  <th className="py-3 px-4">HTTP</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-5">Changes / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {scans.map((s) => (
                  <tr key={s.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3.5 px-5 font-mono tabular-nums text-white">
                      {new Date(s.startedAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 capitalize text-[#A1A5AE]">{s.trigger}</td>
                    <td className="py-3.5 px-4">
                      <PostureIndicator posture={s.posture} />
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[#D4D7DF]">
                      {s.httpStatusCode ?? '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#D4D7DF]">
                      {s.durationMs}ms
                    </td>
                    <td className="py-3.5 px-5 text-[#A1A5AE]">
                      {s.errorMessage || s.changesDetected[0] || 'Completed'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 max-w-xl">
          <h3 className="font-display font-semibold text-base text-white mb-4">
            Website Monitoring Settings
          </h3>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                Website name
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                Client name
              </label>
              <input
                type="text"
                value={editClient}
                onChange={(e) => setEditClient(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                Monitoring frequency
              </label>
              <select
                value={editFreq}
                onChange={(e) => setEditFreq(e.target.value as MonitoringFrequency)}
                className="w-full px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
              >
                {(['hourly', 'every_6h', 'daily', 'weekly'] as MonitoringFrequency[]).map((f) => (
                  <option key={f} value={f} disabled={!allowedFreqs.includes(f)}>
                    {FREQ_LABELS[f]}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2.5 text-sm text-[#D4D7DF] cursor-pointer">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="accent-[#F47B20]"
              />
              <span>Enable automated scheduled scans</span>
            </label>

            <div className="pt-4 flex items-center justify-between border-t border-white/10">
              {membership?.role === 'Owner' || membership?.role === 'Admin' ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="text-xs font-medium text-[#FCA5A5] hover:text-[#F87171] hover:underline cursor-pointer"
                >
                  Remove Website
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
              >
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
