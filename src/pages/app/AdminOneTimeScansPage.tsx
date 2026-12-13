import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Play,
  RefreshCw,
  ScanSearch,
  Search,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedPdf } from '../../client/api.ts';
import { getPlainThreatGuidance } from '../../shared/plainThreatGuidance.ts';
import {
  DeepAuditKind,
  OneTimeOrderWorkflowStatus,
  OneTimeScanOrder,
} from '../../shared/types.ts';
import { PostureIndicator, SeverityIndicator } from '../../components/TekoraBrand.tsx';

const ORDER_FILTER_TABS: ('All' | 'Awaiting payment' | 'Ready to scan' | 'Running' | 'Report generated' | 'Rejected')[] = [
  'All',
  'Awaiting payment',
  'Ready to scan',
  'Running',
  'Report generated',
  'Rejected',
];

export function AdminOneTimeScansPage() {
  const [orders, setOrders] = useState<OneTimeScanOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<(typeof ORDER_FILTER_TABS)[number]>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [adminNotes, setAdminNotes] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [deepKind, setDeepKind] = useState<DeepAuditKind>('firestore_rules');
  const [deepContent, setDeepContent] = useState('');
  const [busyAction, setBusyAction] = useState<
    'confirm' | 'waive' | 'start' | 'reject' | 'notes' | 'pdf' | 'deep_audit' | null
  >(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = async (preserveId?: string) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ orders: OneTimeScanOrder[] }>('/api/admin/one-time-orders');
      setOrders(res.orders);
      const nextSel = preserveId || selectedId || res.orders[0]?.id || null;
      if (nextSel) setSelectedId(nextSel);
    } catch (err: any) {
      setError(err?.message || 'Unable to load one-time scan orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Poll automatically while any scan job is actively executing
  useEffect(() => {
    const runningStatuses: OneTimeOrderWorkflowStatus[] = [
      'Scan queued',
      'Scanning',
      'Analyzing findings',
    ];
    if (!orders.some((o) => runningStatuses.includes(o.workflowStatus))) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiRequest<{ orders: OneTimeScanOrder[] }>('/api/admin/one-time-orders');
        setOrders(res.orders);
      } catch {
        // ignore transient polling errors
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filterTab === 'Awaiting payment' && o.paymentStatus !== 'Awaiting payment') return false;
      if (filterTab === 'Ready to scan' && o.workflowStatus !== 'Payment confirmed') return false;
      if (
        filterTab === 'Running' &&
        !['Scan queued', 'Scanning', 'Analyzing findings'].includes(o.workflowStatus)
      ) {
        return false;
      }
      if (filterTab === 'Report generated' && o.workflowStatus !== 'Report generated') return false;
      if (filterTab === 'Rejected' && o.workflowStatus !== 'Rejected') return false;

      if (!q) return true;
      return (
        o.businessName.toLowerCase().includes(q) ||
        o.normalizedUrl.toLowerCase().includes(q) ||
        o.referenceCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.contactEmail.toLowerCase().includes(q) ||
        (o.paymentReference || '').toLowerCase().includes(q)
      );
    });
  }, [orders, filterTab, search]);

  const selected = filtered.find((o) => o.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (selected) {
      setAdminNotes(selected.adminNotes || '');
      setShowRejectBox(false);
      setRejectReason('');
      if (selected.deepAuditKind) {
        setDeepKind(selected.deepAuditKind);
      }
      setDeepContent('');
    }
  }, [selected?.id]);

  const updateOrderInState = (updated: OneTimeScanOrder) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  };

  const handleConfirmPayment = async (waiveFee = false) => {
    if (!selected) return;
    setError('');
    setNotice('');
    setBusyAction(waiveFee ? 'waive' : 'confirm');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/admin/one-time-orders/${selected.id}/confirm-payment`,
        {
          method: 'POST',
          body: JSON.stringify({ adminNotes, waiveFee }),
        }
      );
      updateOrderInState(res.order);
      setNotice(
        waiveFee
          ? `Promotional 0 ETB fee waiver confirmed for ${res.order.referenceCode}. Ready to launch scan.`
          : `Confirmed ${res.order.priceEtb.toLocaleString()} ETB payment for ${res.order.referenceCode}. Ready to launch security scan.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to confirm payment.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdminDeepAuditRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setNotice('');
    setBusyAction('deep_audit');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/admin/one-time-orders/${selected.id}/deep-audit`,
        {
          method: 'POST',
          body: JSON.stringify({ deepAuditKind: deepKind, content: deepContent }),
        }
      );
      updateOrderInState(res.order);
      setDeepContent('');
      setNotice(
        `Deep Audit evaluated for ${res.order.referenceCode} (${res.order.deepAuditFindings?.length || 0} finding(s)).`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to run Deep Audit.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartScan = async () => {
    if (!selected) return;
    setError('');
    setNotice('');
    setBusyAction('start');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/admin/one-time-orders/${selected.id}/start-scan`,
        { method: 'POST' }
      );
      updateOrderInState(res.order);
      setNotice(`Security scan queued for ${res.order.normalizedUrl}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to start security scan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setNotice('');
    setBusyAction('reject');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/admin/one-time-orders/${selected.id}/reject`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: rejectReason }),
        }
      );
      updateOrderInState(res.order);
      setShowRejectBox(false);
      setNotice(`Order ${res.order.referenceCode} rejected.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to reject order.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setNotice('');
    setBusyAction('notes');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/admin/one-time-orders/${selected.id}/notes`,
        {
          method: 'PATCH',
          body: JSON.stringify({ adminNotes }),
        }
      );
      updateOrderInState(res.order);
      setNotice(`Saved note for ${res.order.referenceCode}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to save note.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!selected) return;
    setError('');
    setBusyAction('pdf');
    try {
      await downloadAuthenticatedPdf(
        `/api/admin/one-time-orders/${selected.id}/pdf`,
        `tekora-${selected.referenceCode.toLowerCase()}-security-report.pdf`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to download PDF report.');
    } finally {
      setBusyAction(null);
    }
  };

  const isScanActive = selected
    ? ['Scan queued', 'Scanning', 'Analyzing findings'].includes(selected.workflowStatus)
    : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
            One-Time Scan Order Management
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Verify authorization records, confirm manual payments (or waive promo external fees),
            launch External &amp; Full Deep Audit jobs, and export customer PDF reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAll(selected?.id)}
          className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-[#181B22] border border-white/12 hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer self-start whitespace-nowrap shrink-0 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-[10px] bg-[#269B69]/12 border border-[#269B69]/30 text-xs text-[#6EE7B7] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#34D399]" />
          <span>{notice}</span>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8D929C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ref, domain, business, customer email, payment ref..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
          />
        </div>

        <div className="flex items-center gap-1 bg-[#0E1015] p-1 rounded-[10px] border border-white/10 overflow-x-auto max-w-full lg:flex-wrap">
          {ORDER_FILTER_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterTab(tab)}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                filterTab === tab
                  ? 'bg-[#F47B20]/15 text-[#FFA756] border border-[#F47B20]/30'
                  : 'text-[#9CA3AF] hover:text-white border border-transparent'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-56 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-8 sm:p-12 text-center">
          <ScanSearch className="w-7 h-7 text-[#6B7280] mx-auto mb-2" />
          <p className="font-display font-semibold text-sm text-white">
            No one-time scan orders match your filter
          </p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Customer orders placed via /security-scan appear here for payment verification and scan
            execution.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left Queue */}
          <div className="lg:col-span-4 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0E1015]">
              <h2 className="font-display font-semibold text-sm text-white">
                Order Queue ({filtered.length})
              </h2>
            </div>
            <div className="divide-y divide-white/8 max-h-[300px] lg:max-h-[700px] overflow-y-auto tekora-scroll">
              {filtered.map((o) => {
                const active = o.id === selected?.id;
                return (
                  <div
                    key={o.id}
                    onClick={() => setSelectedId(o.id)}
                    className={`p-4 cursor-pointer transition-colors ${
                      active ? 'bg-[#F47B20]/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-[#FFA756]">
                        {o.referenceCode}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          o.paymentStatus === 'Payment confirmed'
                            ? 'text-[#34D399]'
                            : o.paymentStatus === 'Rejected'
                            ? 'text-[#F87171]'
                            : 'text-[#FFA756]'
                        }`}
                      >
                        {o.paymentStatus}
                      </span>
                    </div>
                    <p className="mt-1 font-display font-semibold text-sm text-white truncate">
                      {o.businessName}
                    </p>
                    <p className="text-xs font-mono text-[#8D929C] truncate">{o.normalizedUrl}</p>
                    <p className="mt-1.5 text-[11px] text-[#A1A5AE] truncate">
                      {o.customerName} · {o.contactEmail}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#8D929C] tabular-nums">
                      <span>{o.workflowStatus}</span>
                      <span className="font-mono text-[#D4D7DF]">
                        {o.scanTier === 'deep_audit' ? 'Deep Audit' : 'External'} ·{' '}
                        {o.feeWaived ? '0 ETB' : `${o.priceEtb.toLocaleString()} ETB`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Order Controls & Findings */}
          {selected && (
            <div className="lg:col-span-8 min-w-0 space-y-5 sm:space-y-6">
              <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-white/10">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#FFA756]">
                        {selected.referenceCode}
                      </span>
                      <span className="text-white/25">·</span>
                      <span className="text-[#FFA756] font-medium">
                        {selected.scanTier === 'deep_audit'
                          ? 'Full Deep Audit'
                          : 'External Surface Scan'}
                      </span>
                      <span className="text-white/25">·</span>
                      <span className="font-semibold text-white">{selected.workflowStatus}</span>
                      {selected.posture && (
                        <>
                          <span className="text-white/25">·</span>
                          <PostureIndicator posture={selected.posture} />
                        </>
                      )}
                    </div>
                    <h2 className="mt-1.5 font-display font-bold text-lg sm:text-xl text-white">
                      {selected.businessName}
                    </h2>
                    <p className="text-xs font-mono text-[#A1A5AE] break-all mt-0.5">
                      {selected.normalizedUrl}
                    </p>
                    <p className="mt-1 text-xs text-[#8D929C] break-words">
                      Customer: {selected.customerName} ({selected.contactEmail}) · Workspace:{' '}
                      {selected.agencyName}
                    </p>
                  </div>

                  {/* Admin Primary Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {selected.paymentStatus === 'Awaiting payment' &&
                      selected.workflowStatus !== 'Rejected' && (
                        <>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleConfirmPayment(false)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#269B69] hover:bg-[#1E8256] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>
                              {busyAction === 'confirm'
                                ? 'Confirming...'
                                : `Confirm ${selected.priceEtb.toLocaleString()} ETB Payment`}
                            </span>
                          </button>

                          {(selected.scanTier || 'external') === 'external' && (
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleConfirmPayment(true)}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1D2029] hover:bg-[#272B36] border border-[#F47B20]/45 text-[#FFA756] text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <span>
                                {busyAction === 'waive' ? 'Waiving...' : 'Waive Fee (0 ETB Promo)'}
                              </span>
                            </button>
                          )}
                        </>
                      )}

                    {selected.paymentStatus === 'Payment confirmed' &&
                      selected.authorizationConfirmed &&
                      selected.workflowStatus !== 'Rejected' && (
                        <button
                          type="button"
                          disabled={busyAction !== null || isScanActive}
                          onClick={handleStartScan}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1D2029] hover:bg-[#272B36] border border-white/15 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 text-[#F47B20]" />
                          <span>
                            {isScanActive
                              ? `${selected.workflowStatus}...`
                              : selected.workflowStatus === 'Report generated'
                              ? 'Re-Run Scan & Rebuild PDF'
                              : 'Approve & Run Security Scan'}
                          </span>
                        </button>
                      )}

                    {selected.workflowStatus === 'Report generated' && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={handleDownloadPdf}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{busyAction === 'pdf' ? 'Downloading...' : 'Download PDF'}</span>
                      </button>
                    )}

                    {selected.workflowStatus !== 'Rejected' && !isScanActive && (
                      <button
                        type="button"
                        onClick={() => setShowRejectBox((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs font-medium text-[#FCA5A5] hover:bg-[#D94B4B]/20 cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Reject Box */}
                {showRejectBox && (
                  <form
                    onSubmit={handleReject}
                    className="p-4 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 space-y-3"
                  >
                    <label className="block text-xs font-semibold text-[#FCA5A5]">
                      Reason for Rejection
                    </label>
                    <input
                      type="text"
                      required
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="e.g. Authorization could not be verified or duplicate payment"
                      className="w-full px-3 py-2 rounded-[8px] border border-[#D94B4B]/35 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#D94B4B]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRejectBox(false)}
                        className="px-3 py-1.5 text-xs text-[#9CA3AF] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busyAction === 'reject'}
                        className="px-4 py-1.5 rounded-[8px] bg-[#D94B4B] hover:bg-[#BE3B3B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </form>
                )}

                {/* Authorization & Payment Audit Box */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-[10px] bg-[#0E1015] border border-white/10 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                      <span>Authorization Record</span>
                    </div>
                    <p className="text-[#A1A5AE]">{selected.authorizationStatement}</p>
                    <p className="text-[11px] font-mono text-[#8D929C]">
                      Confirmed: {new Date(selected.authorizationConfirmedAt).toLocaleString()} ·
                      Domain: {selected.authorizationTargetDomain}
                    </p>
                  </div>

                  <div className="p-4 rounded-[10px] bg-[#0E1015] border border-white/10 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <CreditCard className="w-4 h-4 text-[#F47B20]" />
                      <span>Payment Verification ({selected.priceEtb.toLocaleString()} ETB)</span>
                    </div>
                    <p className="text-[#A1A5AE]">
                      Status:{' '}
                      <span className="font-semibold text-white">{selected.paymentStatus}</span>
                    </p>
                    <p className="text-[11px] font-mono text-[#8D929C]">
                      Customer Ref: {selected.paymentReference || 'Not submitted yet'}
                      {selected.paymentNote ? ` (${selected.paymentNote})` : ''}
                    </p>
                    {selected.paymentConfirmedAt && (
                      <p className="text-[11px] text-[#34D399]">
                        Confirmed by {selected.paymentConfirmedByName} on{' '}
                        {new Date(selected.paymentConfirmedAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>

                {/* Admin Notes Form */}
                <form onSubmit={handleSaveNotes} className="space-y-2.5">
                  <label className="block text-xs font-medium text-[#D4D7DF]">
                    Administrator / Customer Visible Note
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="Add optional verification comment or customer guidance..."
                      className="flex-1 px-3 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                    />
                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="px-4 py-2 rounded-[10px] bg-[#1D2029] hover:bg-[#272B36] border border-white/15 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {busyAction === 'notes' ? 'Saving...' : 'Save Note'}
                    </button>
                  </div>
                </form>

                {/* Admin Deep Audit Runner / Findings Box for Deep Audit Orders */}
                {selected.scanTier === 'deep_audit' && selected.workflowStatus !== 'Rejected' && (
                  <div className="p-4 rounded-[10px] bg-[#0E1015] border border-white/10 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">
                          Full Deep Audit Inspection ({selected.deepAuditKind || 'not specified'})
                        </p>
                        <p className="text-[11px] text-[#9CA3AF]">
                          {selected.deepAuditFindings
                            ? `Completed (${selected.deepAuditFindings.length} finding(s))`
                            : selected.deepAuditAttached
                            ? 'Customer input attached and ready to analyze on scan launch.'
                            : 'No internal rules or package.json submitted yet.'}
                        </p>
                      </div>
                      {selected.deepAuditPosture && (
                        <PostureIndicator posture={selected.deepAuditPosture} />
                      )}
                    </div>

                    {selected.deepAuditFindings && selected.deepAuditFindings.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        {selected.deepAuditFindings.map((df) => (
                          <div key={df.id} className="p-3 rounded-[8px] bg-[#13151B] border border-white/10 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <SeverityIndicator severity={df.severity} />
                              {df.lineHint && (
                                <span className="font-mono text-[10px] text-[#8D929C]">
                                  {df.lineHint}
                                </span>
                              )}
                            </div>
                            <p className="font-semibold text-white">{df.title}</p>
                            <p className="text-[#9CA3AF]">{df.remediation}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleAdminDeepAuditRun} className="space-y-2.5 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              { id: 'firestore_rules', label: 'Firestore Rules' },
                              { id: 'supabase_rls', label: 'Supabase RLS' },
                              { id: 'package_json', label: 'package.json' },
                            ] as { id: DeepAuditKind; label: string }[]
                          ).map((k) => (
                            <button
                              key={k.id}
                              type="button"
                              onClick={() => setDeepKind(k.id)}
                              className={`px-2.5 py-1 rounded-[8px] border text-[11px] font-medium cursor-pointer ${
                                deepKind === k.id
                                  ? 'bg-[#F47B20] border-[#F47B20] text-white'
                                  : 'bg-[#13151B] border-white/10 text-[#9CA3AF] hover:text-white'
                              }`}
                            >
                              {k.label}
                            </button>
                          ))}
                        </div>
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-white/15 bg-[#13151B] hover:border-white/30 text-[11px] text-[#E5E7EB] cursor-pointer">
                          <Upload className="w-3 h-3 text-[#FFA756]" />
                          <span>Upload File</span>
                          <input
                            type="file"
                            accept=".rules,.sql,.json,.txt"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              if (file.size > 180_000) {
                                setError('File exceeds 180 KB limit.');
                                return;
                              }
                              const text = await file.text();
                              setDeepContent(text);
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <textarea
                        rows={3}
                        required
                        value={deepContent}
                        onChange={(e) => setDeepContent(e.target.value)}
                        placeholder="Paste customer rules, RLS SQL, or package.json to analyze & attach to this order..."
                        className="w-full px-3 py-2 rounded-[8px] border border-white/12 bg-[#13151B] text-xs font-mono text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={busyAction !== null}
                          className="px-3.5 py-1.5 rounded-[8px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          {busyAction === 'deep_audit' ? 'Analyzing...' : 'Analyze & Attach to Order'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* Status Timeline */}
                {selected.statusHistory.length > 0 && (
                  <div className="pt-4 border-t border-white/10 space-y-2">
                    <h3 className="text-xs font-semibold text-white">Order &amp; Job History</h3>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto tekora-scroll text-[11px]">
                      {selected.statusHistory.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-baseline justify-between gap-2 py-1.5 border-b border-white/8"
                        >
                          <span>
                            <span className="font-semibold text-white">{h.status}</span>
                            <span className="text-[#A1A5AE]"> — {h.note}</span>
                          </span>
                          <span className="font-mono text-[#8D929C] tabular-nums">
                            {new Date(h.timestamp).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Recorded Findings */}
              {selected.workflowStatus === 'Report generated' && (
                <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
                  <div className="px-4 sm:px-6 py-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="font-display font-semibold text-base text-white">
                      Detected Findings ({selected.findings.length})
                    </h3>
                    <span className="text-xs font-mono text-[#8D929C] tabular-nums">
                      HTTP {selected.httpStatusCode ?? 'N/A'} · IP {selected.resolvedIp || 'N/A'} ·{' '}
                      {selected.durationMs ?? 0}ms
                    </span>
                  </div>
                  {selected.findings.length === 0 ? (
                    <p className="p-5 sm:p-6 text-xs text-[#9CA3AF]">
                      No passive security findings recorded during this assessment.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/8">
                      {selected.findings.map((f) => {
                        const guidance = getPlainThreatGuidance(f);
                        return (
                          <div key={f.id} className="p-4 sm:p-5 space-y-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <SeverityIndicator severity={f.severity} />
                              <span className="font-mono text-[11px] text-[#8D929C]">
                                {f.ruleKey}
                              </span>
                            </div>
                            <p className="font-semibold text-sm text-white">{f.title}</p>
                            <p className="text-[#A1A5AE]">
                              <span className="font-semibold text-[#FFA756]">Plain advice: </span>
                              {guidance.whatToDo}
                            </p>
                            <pre className="p-3 rounded-[8px] bg-[#0B0C0F] border border-white/10 text-[11px] font-mono text-[#E5E7EB] whitespace-pre-wrap break-all overflow-x-auto">
                              {f.evidence}
                            </pre>
                            <p className="text-[#D4D7DF]">
                              <span className="font-semibold text-white">Technical Fix: </span>
                              {f.remediation}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
