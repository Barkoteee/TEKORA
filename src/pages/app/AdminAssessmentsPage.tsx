import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  Info,
  Lock,
  MinusCircle,
  Play,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedPdf } from '../../client/api.ts';
import {
  AssessmentRequest,
  AssessmentRequestStatus,
  AuthorizationRecord,
  Finding,
  ScanResult,
  SecurityReport,
  Website,
} from '../../shared/types.ts';
import { PostureIndicator, SeverityIndicator } from '../../components/TekoraBrand.tsx';

const REQUEST_STATUSES: AssessmentRequestStatus[] = [
  'New',
  'Under Review',
  'Awaiting Authorization',
  'Approved',
  'In Progress',
  'Completed',
  'Rejected',
];

function StatusBadge({ status }: { status: AssessmentRequestStatus }) {
  const styles: Record<AssessmentRequestStatus, string> = {
    New: 'bg-[#F47B20]/15 text-[#FFA756] border-[#F47B20]/35',
    'Under Review': 'bg-white/8 text-[#E5E7EB] border-white/15',
    'Awaiting Authorization': 'bg-[#FBBF24]/15 text-[#FBBF24] border-[#FBBF24]/30',
    Approved: 'bg-[#269B69]/15 text-[#34D399] border-[#269B69]/35',
    'In Progress': 'bg-[#F47B20]/15 text-[#FFA756] border-[#F47B20]/40',
    Completed: 'bg-[#269B69]/20 text-[#34D399] border-[#269B69]/40',
    Rejected: 'bg-[#D94B4B]/15 text-[#FCA5A5] border-[#D94B4B]/35',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-[6px] border text-[11px] font-medium whitespace-nowrap ${styles[status]}`}>
      {status}
    </span>
  );
}

export function AdminAssessmentsPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [requests, setRequests] = useState<AssessmentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'All' | AssessmentRequestStatus>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<{
    request: AssessmentRequest;
    authorization: AuthorizationRecord | null;
    website: Website | null;
    scans: ScanResult[];
    findings: Finding[];
    reports: SecurityReport[];
  } | null>(null);

  // Action states
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Editable form fields for selected request
  const [nextStatus, setNextStatus] = useState<AssessmentRequestStatus>('New');
  const [verifMethod, setVerifMethod] = useState('Written / Signed Domain Owner Confirmation');
  const [scopeNotes, setScopeNotes] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [progressLabel, setProgressLabel] = useState('');
  const [progressStatus, setProgressStatus] = useState<'pending' | 'in_progress' | 'completed' | 'blocked'>('completed');
  const [progressNote, setProgressNote] = useState('');
  const [execSummaryInput, setExecSummaryInput] = useState('');

  const loadList = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ requests: AssessmentRequest[] }>('/api/admin/assessments');
      setRequests(res.requests);
      if (res.requests.length > 0 && !selectedId) {
        setSelectedId(res.requests[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load assessment requests.');
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await apiRequest<{
        request: AssessmentRequest;
        authorization: AuthorizationRecord | null;
        website: Website | null;
        scans: ScanResult[];
        findings: Finding[];
        reports: SecurityReport[];
      }>(`/api/admin/assessments/${id}`);
      setDetail(res);
      setNextStatus(res.request.status);
      setVerifMethod(
        res.authorization?.verificationMethod || 'Written / Signed Domain Owner Confirmation'
      );
      setScopeNotes(res.authorization?.scopeNotes || '');
    } catch (err: any) {
      setError(err?.message || 'Unable to load assessment details.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    } else {
      setDetail(null);
    }
  }, [selectedId]);

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.companyName.toLowerCase().includes(q) ||
          r.contactName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.normalizedUrl.toLowerCase().includes(q) ||
          r.referenceCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requests, statusFilter, search]);

  const handleVerifyAuth = async (approve: boolean) => {
    if (!detail) return;
    setBusyAction('auth');
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/assessments/${detail.request.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          verifyAuthorization: approve,
          verificationMethod: verifMethod,
          scopeNotes,
          status: approve && detail.request.status === 'New' ? 'Approved' : undefined,
        }),
      });
      await loadList();
      await loadDetail(detail.request.id);
      setNotice(approve ? 'Authorization and scope approved.' : 'Scope approval revoked.');
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Failed to update authorization verification.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateStatus = async () => {
    if (!detail) return;
    setBusyAction('status');
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/assessments/${detail.request.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadList();
      await loadDetail(detail.request.id);
      setNotice(`Status updated to ${nextStatus}.`);
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to update status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !noteInput.trim()) return;
    setBusyAction('note');
    setError('');
    try {
      await apiRequest(`/api/admin/assessments/${detail.request.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ internalNote: noteInput.trim() }),
      });
      setNoteInput('');
      await loadDetail(detail.request.id);
    } catch (err: any) {
      setError(err?.message || 'Unable to save internal note.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !progressLabel.trim()) return;
    setBusyAction('progress');
    setError('');
    try {
      await apiRequest(`/api/admin/assessments/${detail.request.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          progressLabel: progressLabel.trim(),
          progressStatus,
          progressNote: progressNote.trim() || undefined,
        }),
      });
      setProgressLabel('');
      setProgressNote('');
      await loadDetail(detail.request.id);
    } catch (err: any) {
      setError(err?.message || 'Unable to log assessment step.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunScan = async () => {
    if (!detail) return;
    setBusyAction('scan');
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ scan: ScanResult }>(
        `/api/admin/assessments/${detail.request.id}/scan`,
        { method: 'POST' }
      );
      await loadList();
      await loadDetail(detail.request.id);
      setNotice(
        res.scan.status === 'completed'
          ? `Passive assessment scan completed (${res.scan.posture} posture).`
          : `Passive scan could not complete: ${res.scan.errorMessage}`
      );
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Failed to execute authorized passive scan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateReport = async () => {
    if (!detail) return;
    setBusyAction('report');
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{
        report: SecurityReport;
        reused?: boolean;
      }>(`/api/admin/assessments/${detail.request.id}/report`, {
        method: 'POST',
        body: JSON.stringify({
          executiveSummary: execSummaryInput.trim() || undefined,
          scopeNotes: scopeNotes.trim() || undefined,
        }),
      });
      setExecSummaryInput('');
      await loadList();
      await loadDetail(detail.request.id);
      const verLabel = res.report?.version ? `v${res.report.version}` : 'latest';
      setNotice(
        res.reused
          ? `Reused existing ${verLabel} PDF report (${res.report.id}) because assessment data has not changed.`
          : `Generated and saved PDF security report ${verLabel} (${res.report.id}).`
      );
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to generate assessment report.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadAssessmentPdf = async () => {
    if (!detail) return;
    setBusyAction('download');
    setError('');
    setNotice('');
    try {
      const dl = await downloadAuthenticatedPdf(
        `/api/admin/assessments/${detail.request.id}/report/download`,
        `tekora-${detail.request.referenceCode.toLowerCase()}-security-report.pdf`
      );
      await loadList();
      await loadDetail(detail.request.id);
      setNotice(
        `Downloaded PDF report${dl.reportVersion ? ` (v${dl.reportVersion})` : ''}: ${dl.filename}`
      );
      onDataChanged();
    } catch (err: any) {
      setError(err?.message || 'Unable to download PDF security report.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadSavedReportPdf = async (rep: SecurityReport) => {
    setBusyAction(`download-${rep.id}`);
    setError('');
    setNotice('');
    try {
      const dl = await downloadAuthenticatedPdf(
        `/api/admin/reports/${rep.id}/pdf`,
        `tekora-${(rep.assessmentRef || rep.id).toLowerCase()}-security-report.pdf`
      );
      setNotice(`Downloaded PDF report: ${dl.filename}`);
    } catch (err: any) {
      setError(err?.message || 'Unable to download saved PDF report.');
    } finally {
      setBusyAction(null);
    }
  };

  const latestScan = detail?.scans[0] || null;
  const canScan =
    Boolean(detail?.authorization?.scopeApproved) &&
    Boolean(detail && ['Approved', 'In Progress', 'Completed'].includes(detail.request.status));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
            Assessment Requests
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Review customer requests, verify written authorization, execute passive security
            assessments, and attach official PDF reports.
          </p>
        </div>
        <div className="text-xs font-mono text-[#D4D7DF] bg-[#13151B] border border-white/10 rounded-[10px] px-3.5 py-2 self-start shrink-0 tabular-nums">
          {requests.length} total request(s) · {requests.filter((r) => r.status === 'New').length}{' '}
          new
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="cursor-pointer text-[#FCA5A5] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-[10px] bg-[#269B69]/12 border border-[#269B69]/30 text-xs text-[#6EE7B7] flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="cursor-pointer text-[#6EE7B7] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-3.5 sm:p-4 space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#8D929C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reference, company, contact, or URL..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-sm text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full lg:flex-wrap pb-0.5">
          {(['All', ...REQUEST_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-[8px] border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === st
                  ? 'bg-[#F47B20]/15 border-[#F47B20]/40 text-[#FFA756]'
                  : 'bg-[#0E1015] border-white/10 text-[#9CA3AF] hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-64 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-8 sm:p-10 text-center text-sm text-[#9CA3AF]">
          No assessment requests match the current filter. Public submissions from{' '}
          <span className="font-mono text-[#D4D7DF]">/request-assessment</span> appear here
          automatically.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Request Queue */}
          <div className="lg:col-span-4 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] divide-y divide-white/8 max-h-[300px] lg:max-h-[760px] overflow-y-auto tekora-scroll">
            {filtered.map((r) => {
              const active = detail?.request.id === r.id || selectedId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-[#F47B20]/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#FFA756]">
                      {r.referenceCode}
                    </span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1.5 font-semibold text-sm text-white truncate">
                    {r.companyName}
                  </p>
                  <p className="mt-0.5 text-xs font-mono text-[#8D929C] truncate">
                    {r.normalizedUrl}
                  </p>
                  <p className="mt-1 text-[11px] text-[#9CA3AF]">
                    {r.contactName} · {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Request Detail */}
          <div className="lg:col-span-8 min-w-0 space-y-5 sm:space-y-6">
            {detailLoading || !detail ? (
              <div className="h-72 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
            ) : (
              <>
                {/* Header & Customer Context */}
                <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-white/10">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                        <span className="font-mono text-xs font-semibold text-[#FFA756]">
                          {detail.request.referenceCode}
                        </span>
                        <StatusBadge status={detail.request.status} />
                        {detail.website && <PostureIndicator posture={detail.website.posture} />}
                      </div>
                      <h2 className="mt-2 font-display font-bold text-lg sm:text-xl text-white">
                        {detail.request.companyName}
                      </h2>
                      <p className="mt-1 text-xs font-mono text-[#A1A5AE] break-all">
                        {detail.request.normalizedUrl} · {detail.request.businessType}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as AssessmentRequestStatus)}
                        className="min-h-[38px] px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs font-medium text-white focus:outline-none focus:border-[#F47B20]"
                      >
                        {REQUEST_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busyAction === 'status'}
                        onClick={handleUpdateStatus}
                        className="min-h-[38px] px-3.5 py-2 rounded-[10px] bg-[#1D2029] hover:bg-[#272B36] border border-white/15 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Update Status
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div className="p-3.5 rounded-[10px] bg-[#0E1015] border border-white/10">
                      <p className="text-[#8D929C]">Contact Person</p>
                      <p className="mt-1 font-medium text-white">{detail.request.contactName}</p>
                    </div>
                    <div className="p-3.5 rounded-[10px] bg-[#0E1015] border border-white/10">
                      <p className="text-[#8D929C]">Business Email</p>
                      <p className="mt-1 font-mono text-white break-all">{detail.request.email}</p>
                    </div>
                    <div className="p-3.5 rounded-[10px] bg-[#0E1015] border border-white/10">
                      <p className="text-[#8D929C]">Phone</p>
                      <p className="mt-1 font-mono text-white">{detail.request.phone}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-white">
                      Requested Assessment Description
                    </p>
                    <p className="mt-1 text-sm text-[#A1A5AE] leading-relaxed">
                      {detail.request.description}
                    </p>
                  </div>
                </div>

                {/* Authorization & Passive Assessment Control */}
                <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShieldCheck
                        className={`w-5 h-5 shrink-0 ${
                          detail.authorization?.scopeApproved ? 'text-[#34D399]' : 'text-[#F47B20]'
                        }`}
                      />
                      <div className="min-w-0">
                        <h3 className="font-display font-semibold text-base text-white">
                          Authorization Verification &amp; Passive Checks
                        </h3>
                        <p className="text-xs text-[#9CA3AF]">
                          {detail.authorization?.scopeApproved
                            ? `Approved by ${detail.authorization.verifiedByName} on ${new Date(
                                detail.authorization.verifiedAt || detail.request.updatedAt
                              ).toLocaleString()}`
                            : 'Scanning is blocked until an administrator confirms written authorization.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canScan || busyAction === 'scan'}
                      onClick={handleRunScan}
                      className="min-h-[40px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {busyAction === 'scan'
                          ? 'Running Passive Checks...'
                          : 'Run Authorized Passive Assessment'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                        Authorization Verification Method
                      </label>
                      <input
                        type="text"
                        value={verifMethod}
                        onChange={(e) => setVerifMethod(e.target.value)}
                        className="w-full px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#D4D7DF] mb-1.5">
                        Approved Scope Notes
                      </label>
                      <input
                        type="text"
                        value={scopeNotes}
                        onChange={(e) => setScopeNotes(e.target.value)}
                        placeholder="Passive external checks on primary domain only"
                        className="w-full px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {!detail.authorization?.scopeApproved ? (
                      <button
                        type="button"
                        disabled={busyAction === 'auth'}
                        onClick={() => handleVerifyAuth(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#269B69] hover:bg-[#1E8256] text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verify Authorization &amp; Approve Scope</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction === 'auth'}
                        onClick={() => handleVerifyAuth(false)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/35 hover:bg-[#D94B4B]/20 text-[#FCA5A5] text-xs font-medium cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Revoke Scope Approval</span>
                      </button>
                    )}
                  </div>

                  {/* Latest Scan Categories Breakdown */}
                  {latestScan && (
                    <div className="pt-4 border-t border-white/10 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-white">
                          Latest Passive Check Outcomes (
                          {new Date(latestScan.completedAt).toLocaleString()})
                        </span>
                        <span className="font-mono text-[#8D929C] tabular-nums">
                          HTTP {latestScan.httpStatusCode ?? '—'} · {latestScan.durationMs}ms
                        </span>
                      </div>

                      {latestScan.status === 'failed' ? (
                        <div className="p-4 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
                          Scan failed: {latestScan.errorMessage}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {latestScan.categories.map((cat) => (
                            <div
                              key={cat.category}
                              className="p-4 rounded-[10px] bg-[#0E1015] border border-white/10 space-y-2.5"
                            >
                              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                <span className="font-semibold text-xs text-white">
                                  {cat.title}
                                </span>
                                <span className="text-[11px] font-mono text-[#8D929C] tabular-nums">
                                  {cat.passedCount} pass · {cat.issueCount} issue
                                  {cat.inconclusiveCount ? ` · ${cat.inconclusiveCount} incomplete` : ''}
                                  {cat.notApplicableCount ? ` · ${cat.notApplicableCount} n/a` : ''}
                                </span>
                              </div>
                              {cat.items.map((item) => (
                                <div key={item.key} className="text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-medium text-white">{item.label}</span>
                                    {item.status === 'pass' && (
                                      <span className="text-[#34D399] font-medium inline-flex items-center gap-1">
                                        <CheckCircle2 className="w-3 h-3" /> Passed
                                      </span>
                                    )}
                                    {(item.status === 'fail' || item.status === 'warning') && (
                                      <span
                                        className={`font-medium inline-flex items-center gap-1 ${
                                          item.status === 'fail' ? 'text-[#F87171]' : 'text-[#FBBF24]'
                                        }`}
                                      >
                                        <AlertCircle className="w-3 h-3" />{' '}
                                        {item.status === 'fail' ? 'Failed' : 'Warning'}
                                      </span>
                                    )}
                                    {item.status === 'inconclusive' && (
                                      <span className="text-[#FBBF24] font-medium inline-flex items-center gap-1">
                                        <HelpCircle className="w-3 h-3" /> Could Not Complete
                                      </span>
                                    )}
                                    {item.status === 'not_applicable' && (
                                      <span className="text-[#8D929C] font-medium inline-flex items-center gap-1">
                                        <MinusCircle className="w-3 h-3" /> Not Applicable
                                      </span>
                                    )}
                                    {item.status === 'info' && (
                                      <span className="text-[#8D929C] font-medium inline-flex items-center gap-1">
                                        <Info className="w-3 h-3" /> Info
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-[#A1A5AE]">{item.summary}</p>
                                  {item.detectionMethod && (
                                    <p className="mt-0.5 text-[10px] font-mono text-[#8D929C]">
                                      Method: {item.detectionMethod}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Findings */}
                {detail.findings.length > 0 && (
                  <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
                    <div className="px-4 sm:px-6 py-4 border-b border-white/10">
                      <h3 className="font-display font-semibold text-base text-white">
                        Recorded Findings ({detail.findings.length})
                      </h3>
                    </div>
                    <div className="divide-y divide-white/8">
                      {detail.findings.map((f) => (
                        <div key={f.id} className="p-4 sm:p-5 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <SeverityIndicator severity={f.severity} />
                              <span className="text-white/25">·</span>
                              <span className="font-medium text-white">{f.status}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#8D929C]">
                              {new Date(f.detectedAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="font-semibold text-sm text-white">{f.title}</p>
                          {f.detectionMethod && (
                            <p className="font-mono text-[11px] text-[#8D929C]">
                              Detection Method: {f.detectionMethod}
                            </p>
                          )}
                          <p className="text-[#A1A5AE]">{f.whatDetected}</p>
                          <pre className="p-3 rounded-[8px] bg-[#0B0C0F] border border-white/10 text-[11px] font-mono text-[#E5E7EB] whitespace-pre-wrap break-all overflow-x-auto">
                            {f.evidence}
                          </pre>
                          <p className="text-[#D4D7DF]">
                            <span className="font-semibold text-white">Remediation: </span>
                            {f.remediation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Report Generation & Attached PDFs */}
                <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display font-semibold text-base text-white">
                        Assessment Reports ({detail.reports.length})
                      </h3>
                      <p className="text-xs text-[#9CA3AF]">
                        Generate and attach a client-ready PDF security report after a completed
                        scan.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!latestScan || latestScan.status !== 'completed' || busyAction !== null}
                        onClick={handleGenerateReport}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#1D2029] hover:bg-[#272B36] border border-white/15 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#F47B20]" />
                        <span>
                          {busyAction === 'report' ? 'Generating...' : 'Generate Assessment Report'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={!latestScan || latestScan.status !== 'completed' || busyAction !== null}
                        onClick={handleDownloadAssessmentPdf}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {busyAction === 'download' ? 'Preparing PDF...' : 'Download PDF Report'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#D4D7DF] mb-1">
                      Optional Executive Summary Override
                    </label>
                    <textarea
                      rows={2}
                      value={execSummaryInput}
                      onChange={(e) => setExecSummaryInput(e.target.value)}
                      placeholder="Leave blank to auto-generate TEKORA Ethiopia executive summary from scan results..."
                      className="w-full px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                    />
                  </div>

                  {detail.reports.length > 0 && (
                    <div className="divide-y divide-white/8 border border-white/10 rounded-[10px] bg-[#0E1015]">
                      {detail.reports.map((rep) => (
                        <div
                          key={rep.id}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-white">
                              {rep.id}
                              {rep.version ? ` · v${rep.version}` : ''} · Posture: {rep.posture}
                            </p>
                            <p className="text-[#8D929C]">
                              Generated {new Date(rep.createdAt).toLocaleString()} by {rep.createdBy}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction === `download-${rep.id}`}
                            onClick={() => handleDownloadSavedReportPdf(rep)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {busyAction === `download-${rep.id}` ? 'Downloading...' : 'Download PDF'}
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Internal Notes & Assessment Progress */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                  <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-4">
                    <h3 className="font-display font-semibold text-base text-white">
                      Internal Admin Notes
                    </h3>
                    <form onSubmit={handleAddNote} className="space-y-2.5">
                      <textarea
                        rows={2}
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add private analyst note (never exposed publicly)..."
                        className="w-full px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                      />
                      <button
                        type="submit"
                        disabled={!noteInput.trim() || busyAction === 'note'}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[#181B22] border border-white/12 hover:border-[#F47B20]/50 text-xs font-medium text-[#E5E7EB] cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Note</span>
                      </button>
                    </form>
                    <div className="space-y-3 pt-2 border-t border-white/10">
                      {detail.request.internalNotes.length === 0 ? (
                        <p className="text-xs text-[#8D929C]">No internal notes recorded yet.</p>
                      ) : (
                        detail.request.internalNotes.map((n) => (
                          <div
                            key={n.id}
                            className="p-3 rounded-[8px] bg-[#0E1015] border border-white/8 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#8D929C]">
                              <span className="font-medium text-white">{n.authorName}</span>
                              <span>{new Date(n.createdAt).toLocaleString()}</span>
                            </div>
                            <p className="mt-1 text-[#A1A5AE]">{n.content}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-4">
                    <h3 className="font-display font-semibold text-base text-white">
                      Assessment Progress Log
                    </h3>
                    <form onSubmit={handleAddProgress} className="space-y-2.5">
                      <input
                        type="text"
                        value={progressLabel}
                        onChange={(e) => setProgressLabel(e.target.value)}
                        placeholder="Milestone (e.g., Called client to verify domain DNS)"
                        className="w-full px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={progressStatus}
                          onChange={(e) => setProgressStatus(e.target.value as any)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-xs text-white focus:outline-none focus:border-[#F47B20]"
                        >
                          <option value="completed">Completed</option>
                          <option value="in_progress">In Progress</option>
                          <option value="pending">Pending</option>
                          <option value="blocked">Blocked</option>
                        </select>
                        <input
                          type="text"
                          value={progressNote}
                          onChange={(e) => setProgressNote(e.target.value)}
                          placeholder="Optional note"
                          className="min-h-[38px] px-2.5 py-1.5 rounded-[8px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={!progressLabel.trim() || busyAction === 'progress'}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[#181B22] border border-white/12 hover:border-[#F47B20]/50 text-xs font-medium text-[#E5E7EB] cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Log Progress</span>
                      </button>
                    </form>
                    <div className="space-y-2.5 pt-2 border-t border-white/10 max-h-60 overflow-y-auto tekora-scroll">
                      {detail.request.progressLog.map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-[8px] bg-[#0E1015] border border-white/8 text-xs"
                        >
                          <p className="font-medium text-white">{p.label}</p>
                          {p.note && <p className="text-[#A1A5AE] mt-0.5">{p.note}</p>}
                          <p className="text-[11px] text-[#8D929C] mt-0.5">
                            {p.actorName} · {new Date(p.timestamp).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
