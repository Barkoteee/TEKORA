import React, { useEffect, useState } from 'react';
import { Download, FileText, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { apiRequest } from '../../client/api.ts';
import { useAuth } from '../../client/AuthContext.tsx';
import { exportSecurityReportPdf } from '../../client/pdfExport.ts';
import { getPlainThreatGuidance } from '../../shared/plainThreatGuidance.ts';
import {
  AgencyMembership,
  AuditLogEntry,
  Role,
  SecurityReport,
  Website,
} from '../../shared/types.ts';
import { PostureIndicator } from '../../components/TekoraBrand.tsx';

export function ReportsPage() {
  const { plan, membership } = useAuth();
  const [reports, setReports] = useState<SecurityReport[]>([]);
  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);

  const [websiteId, setWebsiteId] = useState('');
  const [periodDays, setPeriodDays] = useState(30);
  const [whiteLabel, setWhiteLabel] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [previewReport, setPreviewReport] = useState<SecurityReport | null>(null);
  const [error, setError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [rptRes, webRes] = await Promise.all([
        apiRequest<{ reports: SecurityReport[] }>('/api/reports'),
        apiRequest<{ websites: Website[] }>('/api/websites'),
      ]);
      setReports(rptRes.reports);
      setWebsites(webRes.websites);
      if (webRes.websites.length > 0 && !websiteId) {
        setWebsiteId(webRes.websites[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!websiteId) return;
    setGenerating(true);
    setError('');
    try {
      const res = await apiRequest<{ report: SecurityReport }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ websiteId, periodDays, whiteLabel }),
      });
      setPreviewReport(res.report);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to generate report.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/reports/${id}`, { method: 'DELETE' });
    if (previewReport?.id === id) setPreviewReport(null);
    await loadAll();
  };

  const canDelete = membership?.role === 'Owner' || membership?.role === 'Admin';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Reports</h1>
        <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
          Generate client-ready security posture summaries and export formatted PDFs.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">Website</label>
          <select
            value={websiteId}
            onChange={(e) => setWebsiteId(e.target.value)}
            required
            className="w-full min-h-[42px] px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
          >
            {websites.length === 0 && <option value="">No websites available</option>}
            {websites.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.url})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
            Monitoring window
          </label>
          <select
            value={periodDays}
            onChange={(e) => setPeriodDays(Number(e.target.value))}
            className="w-full min-h-[42px] px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
          >
            <option value={7}>Last 7 days</option>
            <option value={30} disabled={(plan?.historyDays ?? 30) < 30}>
              Last 30 days {(plan?.historyDays ?? 30) < 30 ? '(Essential+)' : ''}
            </option>
            <option value={90} disabled={(plan?.historyDays ?? 30) < 90}>
              Last 90 days {(plan?.historyDays ?? 30) < 90 ? '(Business+)' : ''}
            </option>
          </select>
        </div>

        <div className="md:col-span-2 flex items-center md:h-10 py-1 md:py-0">
          <label className="flex items-center gap-2 text-xs text-[#D4D7DF] cursor-pointer">
            <input
              type="checkbox"
              disabled={!plan?.whiteLabelReports}
              checked={whiteLabel}
              onChange={(e) => setWhiteLabel(e.target.checked)}
              className="accent-[#F47B20]"
            />
            <span className={!plan?.whiteLabelReports ? 'text-[#6B7280]' : ''}>
              White-label {!plan?.whiteLabelReports ? '(Agency)' : ''}
            </span>
          </label>
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={generating || websites.length === 0}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{generating ? 'Building...' : 'Generate'}</span>
          </button>
        </div>
      </form>

      {/* Saved Reports List */}
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10">
          <h2 className="font-display font-semibold text-base text-white">Saved reports</h2>
        </div>
        {loading ? (
          <div className="h-40 animate-pulse" />
        ) : reports.length === 0 ? (
          <div className="p-8 sm:p-10 text-center">
            <FileText className="w-6 h-6 text-[#6B7280] mx-auto mb-2" />
            <p className="text-sm text-[#8D929C]">
              No reports generated yet. Select a website above to create your first PDF posture
              report.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {reports.map((r) => (
              <div
                key={r.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 hover:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                    <span className="font-display font-semibold text-sm text-white">
                      {r.websiteName}
                    </span>
                    <PostureIndicator posture={r.posture} />
                    {r.whiteLabel && (
                      <span className="text-xs text-[#FFA756]">White-label ({r.brandName})</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#8D929C] tabular-nums">
                    {new Date(r.periodStart).toLocaleDateString()} –{' '}
                    {new Date(r.periodEnd).toLocaleDateString()} · Generated{' '}
                    {new Date(r.createdAt).toLocaleString()} by {r.createdBy}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewReport(r)}
                    className="min-h-[36px] px-3 py-1.5 rounded-[8px] border border-white/12 bg-[#181B22] hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSecurityReportPdf(r)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export PDF</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[8px] border border-white/12 bg-[#181B22] text-[#8D929C] hover:text-[#F87171] cursor-pointer"
                      aria-label="Delete report"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Report Preview Modal */}
      {previewReport && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#13151B] border border-white/15 rounded-[14px] max-w-3xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#FFA756] font-medium">{previewReport.brandName}</p>
                <h3 className="font-display font-bold text-base sm:text-lg text-white break-words">
                  {previewReport.websiteName} — Security Posture Report
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => exportSecurityReportPdf(previewReport)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewReport(null)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-[10px] border border-white/12 bg-[#181B22] text-[#9CA3AF] hover:text-white cursor-pointer"
                  aria-label="Close report preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-[12px] bg-[#0E1015] border border-white/10">
                <div>
                  <p className="text-[11px] text-[#8D929C]">Posture</p>
                  <p className="mt-1 font-semibold text-white">{previewReport.posture}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#8D929C]">Critical</p>
                  <p className="mt-1 font-bold text-[#F87171] tabular-nums">
                    {previewReport.summary.critical}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#8D929C]">High</p>
                  <p className="mt-1 font-bold text-[#FB923C] tabular-nums">
                    {previewReport.summary.high}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#8D929C]">Med / Low</p>
                  <p className="mt-1 font-bold text-[#FBBF24] tabular-nums">
                    {previewReport.summary.medium + previewReport.summary.low}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-[11px] text-[#8D929C]">Scans</p>
                  <p className="mt-1 font-bold text-white tabular-nums">
                    {previewReport.summary.scansInPeriod}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="font-display font-semibold text-base text-white mb-3">
                  Findings ({previewReport.findingsSnapshot.length})
                </h4>
                {previewReport.findingsSnapshot.length === 0 ? (
                  <p className="text-xs text-[#8D929C]">No findings recorded.</p>
                ) : (
                  <div className="space-y-4">
                    {previewReport.findingsSnapshot.map((f) => {
                      const guidance = getPlainThreatGuidance(f);
                      return (
                        <div key={f.id} className="p-4 rounded-[10px] border border-white/10 bg-[#0E1015] space-y-2">
                          <div className="text-xs font-semibold text-white">
                            [{f.severity} · {f.status}] {f.title}
                          </div>
                          <div className="p-3 rounded-[8px] bg-[#F47B20]/10 border border-[#F47B20]/25 space-y-1.5">
                            <p className="text-xs text-[#E5E7EB]">
                              <span className="font-semibold text-[#FFA756]">In simple terms: </span>
                              {guidance.whatItMeans}
                            </p>
                            <p className="text-xs text-[#E5E7EB]">
                              <span className="font-semibold text-[#FFA756]">What you should do: </span>
                              {guidance.whatToDo}
                            </p>
                            <p className="text-[11px] text-[#9CA3AF]">
                              Who handles this: {guidance.whoShouldHelp} · Timing: {guidance.urgencyPlain}
                            </p>
                          </div>
                          <p className="text-xs text-[#A1A5AE]">Technical summary: {f.whatDetected}</p>
                          <p className="text-xs font-mono text-[#8D929C] break-all">
                            Evidence: {f.evidence}
                          </p>
                          <p className="text-xs text-[#D4D7DF]">
                            <span className="font-semibold text-white">Developer fix: </span>
                            {f.remediation}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TeamPage() {
  const { membership, plan } = useAuth();
  const [members, setMembers] = useState<AgencyMembership[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [tab, setTab] = useState<'members' | 'audit'>('members');
  const [loading, setLoading] = useState(true);

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('Member');
  const [showInvite, setShowInvite] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTeam = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ members: AgencyMembership[]; auditLogs: AuditLogEntry[] }>(
        '/api/team'
      );
      setMembers(res.members);
      setAuditLogs(res.auditLogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeam();
  }, []);

  const canManage = membership?.role === 'Owner' || membership?.role === 'Admin';

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/team/invite', {
        method: 'POST',
        body: JSON.stringify({ name: inviteName, email: inviteEmail, role: inviteRole }),
      });
      setShowInvite(false);
      setInviteName('');
      setInviteEmail('');
      await loadTeam();
    } catch (err: any) {
      setError(err?.message || 'Unable to invite member.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (id: string, role: Role) => {
    setError('');
    try {
      await apiRequest(`/api/team/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await loadTeam();
    } catch (err: any) {
      setError(err?.message || 'Unable to update role.');
    }
  };

  const handleRemove = async (id: string) => {
    setError('');
    try {
      await apiRequest(`/api/team/${id}`, { method: 'DELETE' });
      await loadTeam();
    } catch (err: any) {
      setError(err?.message || 'Unable to remove member.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">Team &amp; Access</h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Manage role-based agency access ({members.length} / {plan?.maxTeamMembers ?? 1} seats
            used).
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowInvite(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer self-start"
          >
            <UserPlus className="w-4 h-4" />
            <span>Invite Member</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="inline-flex items-center gap-1 p-1 bg-[#13151B] border border-white/10 rounded-[10px] max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('members')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'members'
              ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
              : 'text-[#9CA3AF] hover:text-white border border-transparent'
          }`}
        >
          Team Members ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'audit'
              ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
              : 'text-[#9CA3AF] hover:text-white border border-transparent'
          }`}
        >
          Audit Log ({auditLogs.length})
        </button>
      </div>

      {tab === 'members' && (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
          {loading ? (
            <div className="h-40 animate-pulse" />
          ) : (
            <>
              {/* Mobile Member Cards */}
              <div className="md:hidden divide-y divide-white/8">
                {members.map((m) => (
                  <div key={m.id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-sm text-white truncate">{m.name}</div>
                        <div className="text-[#8D929C] break-all">{m.email}</div>
                      </div>
                      <span className="capitalize text-[11px] font-medium text-[#A1A5AE] shrink-0">
                        {m.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {canManage ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value as Role)}
                          className="min-h-[36px] px-2.5 py-1 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white text-xs"
                        >
                          <option value="Owner">Owner</option>
                          <option value="Admin">Admin</option>
                          <option value="Member">Member</option>
                        </select>
                      ) : (
                        <span className="font-medium text-white">{m.role}</span>
                      )}
                      <div className="flex items-center gap-3">
                        <span className="text-[#8D929C] tabular-nums">
                          {new Date(m.invitedAt).toLocaleDateString()}
                        </span>
                        {canManage && m.id !== membership?.id && (
                          <button
                            type="button"
                            onClick={() => handleRemove(m.id)}
                            className="text-[#F87171] hover:underline cursor-pointer font-medium"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#0E1015] text-xs font-medium text-[#8D929C]">
                      <th className="py-3 px-5">Member</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Added</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-xs">
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-white">{m.name}</div>
                          <div className="text-[#8D929C]">{m.email}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          {canManage ? (
                            <select
                              value={m.role}
                              onChange={(e) => handleRoleChange(m.id, e.target.value as Role)}
                              className="px-2.5 py-1 rounded-[8px] border border-white/12 bg-[#0D0F14] text-white text-xs"
                            >
                              <option value="Owner">Owner</option>
                              <option value="Admin">Admin</option>
                              <option value="Member">Member</option>
                            </select>
                          ) : (
                            <span className="font-medium text-white">{m.role}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 capitalize text-[#A1A5AE]">{m.status}</td>
                        <td className="py-3.5 px-4 text-[#8D929C] tabular-nums">
                          {new Date(m.invitedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {canManage && m.id !== membership?.id && (
                            <button
                              type="button"
                              onClick={() => handleRemove(m.id)}
                              className="text-[#F87171] hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
          {/* Mobile Audit Log Cards */}
          <div className="md:hidden divide-y divide-white/8">
            {auditLogs.map((a) => (
              <div key={a.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[#FFA756] font-semibold">{a.action}</span>
                  <span className="font-mono text-[11px] text-[#8D929C] tabular-nums">
                    {new Date(a.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="font-medium text-white">
                  {a.actorName} → <span className="font-normal text-[#A1A5AE]">{a.target}</span>
                </p>
                <p className="text-[#9CA3AF] leading-relaxed">{a.details}</p>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#0E1015] font-medium text-[#8D929C]">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-5 font-mono tabular-nums text-[#8D929C]">
                      {new Date(a.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-medium text-white">{a.actorName}</td>
                    <td className="py-3 px-4 font-mono text-[#FFA756]">{a.action}</td>
                    <td className="py-3 px-4 text-[#A1A5AE]">{a.target}</td>
                    <td className="py-3 px-5 text-[#A1A5AE]">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showInvite && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#13151B] border border-white/15 rounded-[14px] max-w-md w-full p-4 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <h2 className="font-display font-bold text-lg text-white">Invite Team Member</h2>
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="p-1 text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleInvite} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">Full name</label>
                <input
                  type="text"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Role)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white focus:outline-none focus:border-[#F47B20]"
                >
                  <option value="Member">Member (View, scan, and review findings)</option>
                  <option value="Admin">Admin (Manage websites, team, and settings)</option>
                  <option value="Owner">Owner (Full billing &amp; administrative control)</option>
                </select>
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowInvite(false)}
                  className="px-4 py-2 rounded-[10px] border border-white/12 bg-[#181B22] text-xs font-medium text-[#D4D7DF] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting ? 'Inviting...' : 'Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
