import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import { Finding, FindingStatus, Severity } from '../../shared/types.ts';
import { FindingStatusLabel, SeverityIndicator } from '../../components/TekoraBrand.tsx';

export function FindingsPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | FindingStatus>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadFindings = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ findings: Finding[] }>('/api/findings');
      setFindings(res.findings);
      if (res.findings.length > 0 && !selectedId) {
        setSelectedId(res.findings[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load findings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFindings();
  }, []);

  const filtered = useMemo(() => {
    return findings.filter((f) => {
      if (severityFilter !== 'All' && f.severity !== severityFilter) return false;
      if (statusFilter !== 'All' && f.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          f.title.toLowerCase().includes(q) ||
          f.websiteName.toLowerCase().includes(q) ||
          f.affectedResource.toLowerCase().includes(q) ||
          f.evidence.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [findings, severityFilter, statusFilter, search]);

  const selected = useMemo(
    () => filtered.find((f) => f.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  const handleUpdateStatus = async (finding: Finding, status: FindingStatus) => {
    setBusyId(finding.id);
    setError('');
    try {
      await apiRequest(`/api/findings/${finding.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadFindings();
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to update finding status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRecheck = async (finding: Finding) => {
    setBusyId(finding.id);
    setError('');
    try {
      await apiRequest(`/api/findings/${finding.id}/recheck`, { method: 'POST' });
      await loadFindings();
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Recheck scan failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Findings</h1>
        <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
          Evidence-backed security observations across your monitored websites.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5] flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-3.5 sm:p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8D929C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search findings, websites, or evidence..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'All' | Severity)}
            className="min-h-[40px] px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs font-medium text-white focus:outline-none focus:border-[#F47B20]"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
            <option value="Informational">Informational</option>
          </select>

          <div className="inline-flex items-center gap-1 p-1 bg-[#0E1015] border border-white/10 rounded-[10px] max-w-full overflow-x-auto">
            {(['All', 'Open', 'Reviewed', 'Resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
                    : 'text-[#9CA3AF] hover:text-white border border-transparent'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-64 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-8 sm:p-10 text-center">
          <p className="text-sm text-[#9CA3AF]">
            {findings.length === 0
              ? 'No findings recorded yet. Add and scan a website to inspect its security posture.'
              : 'No findings match your current filters.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Findings List */}
          <div className="lg:col-span-5 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] divide-y divide-white/8 max-h-[300px] lg:max-h-[760px] overflow-y-auto tekora-scroll">
            {filtered.map((f) => {
              const isSel = selected?.id === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSel ? 'bg-[#F47B20]/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityIndicator severity={f.severity} />
                    <FindingStatusLabel status={f.status} />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-white leading-snug">
                    {f.title}
                  </p>
                  <p className="mt-1 text-xs text-[#8D929C]">
                    {f.websiteName} · Detected {new Date(f.detectedAt).toLocaleDateString()}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Finding Detail */}
          {selected && (
            <div className="lg:col-span-7 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-5 sm:space-y-6">
              <div className="pb-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <SeverityIndicator severity={selected.severity} />
                    <span className="text-white/20">·</span>
                    <FindingStatusLabel status={selected.status} />
                    <span className="text-white/20">·</span>
                    <span className="text-[#8D929C]">Confidence: {selected.confidence}</span>
                  </div>
                  <h2 className="mt-2 font-display font-bold text-lg sm:text-xl text-white">
                    {selected.title}
                  </h2>
                  <p className="mt-1 text-xs font-mono text-[#9CA3AF] break-all">
                    {selected.websiteName} · {selected.affectedResource}
                  </p>
                  {selected.detectionMethod && (
                    <p className="mt-1 text-xs font-mono text-[#8D929C]">
                      Detection method: {selected.detectionMethod}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {selected.status === 'Open' && (
                    <button
                      type="button"
                      disabled={busyId === selected.id}
                      onClick={() => handleUpdateStatus(selected, 'Reviewed')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#181B22] hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Mark Reviewed</span>
                    </button>
                  )}
                  {selected.status !== 'Resolved' ? (
                    <button
                      type="button"
                      disabled={busyId === selected.id}
                      onClick={() => handleUpdateStatus(selected, 'Resolved')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#269B69]/40 bg-[#269B69]/12 text-xs font-medium text-[#34D399] hover:bg-[#269B69]/20 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Resolved</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === selected.id}
                      onClick={() => handleUpdateStatus(selected, 'Open')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#181B22] text-xs font-medium text-[#D4D7DF] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reopen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => handleRecheck(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{busyId === selected.id ? 'Rechecking...' : 'Recheck Finding'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-5 text-sm">
                <div>
                  <h3 className="text-xs font-semibold text-white">1. What was detected?</h3>
                  <p className="mt-1 text-[#A1A5AE] leading-relaxed">{selected.whatDetected}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">2. Why does it matter?</h3>
                  <p className="mt-1 text-[#A1A5AE] leading-relaxed">{selected.whyMatters}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">
                    3. Supporting scan evidence
                  </h3>
                  <pre className="mt-1.5 p-3.5 rounded-[10px] bg-[#0B0C0F] border border-white/10 text-xs font-mono text-[#E5E7EB] whitespace-pre-wrap break-all">
                    {selected.evidence}
                  </pre>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">
                    4. What should you do next?
                  </h3>
                  <p className="mt-1 text-[#E5E7EB] leading-relaxed">{selected.remediation}</p>
                </div>
              </div>

              {/* History Timeline */}
              <div className="pt-5 border-t border-white/10">
                <h3 className="text-xs font-semibold text-white mb-3">Finding history</h3>
                <div className="space-y-2.5">
                  {selected.history.map((h) => (
                    <div key={h.id} className="text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-4">
                      <div>
                        <span className="font-medium text-white capitalize">{h.action}</span>
                        <span className="text-[#8D929C]"> by {h.actorName} — </span>
                        <span className="text-[#A1A5AE]">{h.note}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#8D929C] shrink-0 tabular-nums">
                        {new Date(h.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
