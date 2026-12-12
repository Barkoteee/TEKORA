import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Download,
  FileText,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedPdf } from '../../client/api.ts';
import { getPlainThreatGuidance } from '../../shared/plainThreatGuidance.ts';
import {
  ONE_TIME_SCAN_PRICE_ETB,
  OneTimeScanOrder,
} from '../../shared/types.ts';
import { PostureIndicator, SeverityIndicator } from '../../components/TekoraBrand.tsx';

interface OneTimeScansPageProps {
  navigate: (to: string) => void;
}

export function OneTimeScansPage({ navigate }: OneTimeScansPageProps) {
  const [orders, setOrders] = useState<OneTimeScanOrder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [payRefInput, setPayRefInput] = useState('');
  const [payNoteInput, setPayNoteInput] = useState('');
  const [submittingPayRef, setSubmittingPayRef] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadOrders = async (preserveId?: string) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ orders: OneTimeScanOrder[] }>('/api/one-time-orders');
      setOrders(res.orders);
      const nextId = preserveId || selectedId || res.orders[0]?.id || null;
      if (nextId) setSelectedId(nextId);
    } catch (err: any) {
      setError(err?.message || 'Unable to load one-time security scan orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const selected = orders.find((o) => o.id === selectedId) || orders[0] || null;

  useEffect(() => {
    if (selected) {
      setPayRefInput(selected.paymentReference || '');
      setPayNoteInput(selected.paymentNote || '');
    }
  }, [selected?.id]);

  // Auto-poll when any visible order is actively scanning
  useEffect(() => {
    const hasRunning = orders.some((o) =>
      ['Scan queued', 'Scanning', 'Analyzing findings'].includes(o.workflowStatus)
    );
    if (!hasRunning) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiRequest<{ orders: OneTimeScanOrder[] }>('/api/one-time-orders');
        setOrders(res.orders);
      } catch {
        // ignore transient polling error
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [orders]);

  const handleSubmitPaymentReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setNotice('');
    setSubmittingPayRef(true);
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/one-time-orders/${selected.id}/payment-reference`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            paymentReference: payRefInput,
            paymentNote: payNoteInput,
          }),
        }
      );
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setNotice(
        `Payment reference recorded for ${res.order.referenceCode}. Scanning begins after administrator payment verification.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to save payment reference.');
    } finally {
      setSubmittingPayRef(false);
    }
  };

  const handleDownloadPdf = async (order: OneTimeScanOrder) => {
    setError('');
    setDownloadingId(order.id);
    try {
      await downloadAuthenticatedPdf(
        `/api/one-time-orders/${order.id}/pdf`,
        `tekora-${order.referenceCode.toLowerCase()}-security-report.pdf`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to download PDF report.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
            One-Time Security Scans
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#9CA3AF]">
            Track your standalone {ONE_TIME_SCAN_PRICE_ETB.toLocaleString()} ETB website security
            scan orders, payment confirmation status, findings, and PDF security reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          <button
            type="button"
            onClick={() => loadOrders(selected?.id)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#181B22] hover:border-white/25 text-xs font-medium text-[#E5E7EB] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/security-scan')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
          >
            <span>Request New Scan (4,500 ETB)</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-[10px] bg-[#269B69]/12 border border-[#269B69]/30 text-xs text-[#6EE7B7] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="h-56 bg-[#13151B] border border-white/10 rounded-[12px] animate-pulse" />
      ) : orders.length === 0 ? (
        <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-6 sm:p-12 text-center space-y-3">
          <ScanSearch className="w-8 h-8 text-[#F47B20] mx-auto" />
          <h2 className="font-display font-semibold text-base text-white">
            No One-Time Security Scan Orders Yet
          </h2>
          <p className="text-xs text-[#9CA3AF] max-w-md mx-auto leading-relaxed">
            Order a professional one-time website security assessment for 4,500 ETB per website
            without changing or consuming your monthly monitoring subscription slots.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/security-scan')}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
            >
              <span>Order One-Time Security Scan (4,500 ETB)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : selected ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Orders List */}
          <div className="lg:col-span-4 min-w-0 bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm text-white">
                My One-Time Orders ({orders.length})
              </h2>
            </div>
            <div className="divide-y divide-white/8 max-h-[280px] lg:max-h-[640px] overflow-y-auto tekora-scroll">
              {orders.map((o) => {
                const active = o.id === selected.id;
                return (
                  <div
                    key={o.id}
                    onClick={() => setSelectedId(o.id)}
                    className={`p-3.5 sm:p-4 cursor-pointer transition-colors ${
                      active ? 'bg-[#F47B20]/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-[#FFA756]">
                        {o.referenceCode}
                      </span>
                      <span className="text-[11px] font-medium text-[#E5E7EB] truncate">
                        {o.workflowStatus}
                      </span>
                    </div>
                    <p className="mt-1 font-display font-semibold text-sm text-white truncate">
                      {o.businessName}
                    </p>
                    <p className="text-xs font-mono text-[#8D929C] truncate">{o.normalizedUrl}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#8D929C] tabular-nums">
                      <span>{o.priceEtb.toLocaleString()} ETB</span>
                      <span>{new Date(o.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Order Detail, Payment & Findings */}
          <div className="lg:col-span-8 min-w-0 space-y-5 sm:space-y-6">
            <div className="bg-[#13151B] border border-white/10 rounded-[12px] p-4 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-white/10">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#FFA756]">
                      {selected.referenceCode}
                    </span>
                    <span className="text-white/20">·</span>
                    <span className="font-semibold text-white">{selected.workflowStatus}</span>
                    <span className="text-white/20">·</span>
                    <span className="text-[#8D929C] tabular-nums">
                      {selected.priceEtb.toLocaleString()} ETB
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display font-bold text-xl text-white">
                    {selected.businessName}
                  </h2>
                  <p className="text-xs font-mono text-[#9CA3AF] break-all mt-0.5">
                    {selected.normalizedUrl}
                  </p>
                </div>

                {selected.workflowStatus === 'Report generated' && (
                  <button
                    type="button"
                    disabled={downloadingId === selected.id}
                    onClick={() => handleDownloadPdf(selected)}
                    className="min-h-[40px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {downloadingId === selected.id ? 'Preparing PDF...' : 'Download PDF Report'}
                    </span>
                  </button>
                )}
              </div>

              {/* Order & Payment Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-white/10 rounded-[10px] divide-y sm:divide-y-0 sm:divide-x divide-white/10 bg-[#0E1015] text-xs">
                <div className="p-3 sm:p-3.5">
                  <span className="text-[#8D929C] block">One-Time Fee</span>
                  <span className="mt-1 font-display font-bold text-base text-white tabular-nums block">
                    {selected.priceEtb.toLocaleString()} ETB
                  </span>
                </div>
                <div className="p-3 sm:p-3.5">
                  <span className="text-[#8D929C] block">Payment Status</span>
                  <span
                    className={`mt-1 font-semibold block ${
                      selected.paymentStatus === 'Payment confirmed'
                        ? 'text-[#34D399]'
                        : selected.paymentStatus === 'Rejected'
                        ? 'text-[#F87171]'
                        : 'text-[#FFA756]'
                    }`}
                  >
                    {selected.paymentStatus}
                  </span>
                </div>
                <div className="p-3 sm:p-3.5">
                  <span className="text-[#8D929C] block">Authorization</span>
                  <span className="mt-1 font-medium text-[#34D399] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified on file
                  </span>
                </div>
              </div>

              {/* Manual Payment Submission Box if Awaiting Payment */}
              {selected.paymentStatus === 'Awaiting payment' &&
                selected.workflowStatus !== 'Rejected' && (
                  <form
                    onSubmit={handleSubmitPaymentReference}
                    className="p-4 sm:p-5 rounded-[12px] bg-[#F47B20]/10 border border-[#F47B20]/30 space-y-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <CreditCard className="w-4 h-4 text-[#FFA756] shrink-0 mt-0.5" />
                      <div className="text-xs text-[#E5E7EB] leading-relaxed">
                        <p className="font-semibold text-white">
                          Payment Pending — {selected.priceEtb.toLocaleString()} ETB One-Time
                        </p>
                        <p className="text-[#D4D7DF] mt-0.5">
                          Submit your bank transfer or Telebirr reference number for order{' '}
                          <span className="font-mono font-semibold text-white">{selected.referenceCode}</span>.
                          Scanning will start once TEKORA confirms payment receipt.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={payRefInput}
                        onChange={(e) => setPayRefInput(e.target.value)}
                        placeholder="Bank / Telebirr Reference #"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] font-mono focus:outline-none focus:border-[#F47B20]"
                      />
                      <input
                        type="text"
                        value={payNoteInput}
                        onChange={(e) => setPayNoteInput(e.target.value)}
                        placeholder="Optional payment note (bank / sender)"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-[10px] border border-white/12 bg-[#0D0F14] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submittingPayRef}
                        className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                      >
                        {submittingPayRef ? 'Saving Reference...' : 'Submit Payment Reference'}
                      </button>
                    </div>
                  </form>
                )}

              {selected.workflowStatus === 'Rejected' && (
                <div className="p-4 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
                  Order rejected: {selected.rejectionReason || 'Contact TEKORA support for details.'}
                </div>
              )}

              {selected.workflowStatus === 'Payment confirmed' && (
                <div className="p-4 rounded-[10px] bg-[#0E1015] border border-white/10 text-xs text-[#E5E7EB] flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-[#F47B20] shrink-0" />
                  <span>
                    Payment confirmed ({selected.priceEtb.toLocaleString()} ETB). Your authorized
                    external security scan is queued for execution by TEKORA.
                  </span>
                </div>
              )}

              {['Scan queued', 'Scanning', 'Analyzing findings'].includes(
                selected.workflowStatus
              ) && (
                <div className="p-4 rounded-[10px] bg-[#F47B20]/10 border border-[#F47B20]/30 text-xs text-[#FFD7BA] flex items-center gap-2.5">
                  <RefreshCw className="w-4 h-4 text-[#FFA756] animate-spin shrink-0" />
                  <span>
                    <span className="font-semibold text-white">{selected.workflowStatus}: </span>
                    TEKORA is currently performing external passive checks against{' '}
                    <span className="font-mono text-white">{selected.hostname}</span>. This view updates
                    automatically.
                  </span>
                </div>
              )}

              {selected.workflowStatus === 'Failed' && (
                <div className="p-4 rounded-[10px] bg-[#D94B4B]/12 border border-[#D94B4B]/30 text-xs text-[#FCA5A5]">
                  Scan issue: {selected.errorMessage || 'Unable to reach target website cleanly.'}
                </div>
              )}

              {selected.adminNotes && (
                <div className="p-3.5 rounded-[10px] bg-[#0E1015] border border-white/10 text-xs text-[#E5E7EB]">
                  <span className="font-semibold text-white">Administrator Note: </span>
                  {selected.adminNotes}
                </div>
              )}

              {/* Completed Breakdown Metrics */}
              {selected.workflowStatus === 'Report generated' && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-white/10 rounded-[10px] bg-[#0E1015]">
                    <div className="p-3 sm:p-3.5 border-b border-r sm:border-b-0 border-white/10">
                      <p className="text-[11px] text-[#8D929C]">Overall Posture</p>
                      <div className="mt-1">
                        <PostureIndicator posture={selected.posture || 'Warning'} />
                      </div>
                    </div>
                    <div className="p-3 sm:p-3.5 border-b sm:border-b-0 sm:border-r border-white/10">
                      <p className="text-[11px] text-[#8D929C]">Passed Checks</p>
                      <p className="mt-1 font-display font-bold text-xl text-[#34D399] tabular-nums">
                        {selected.checkBreakdown.passed}
                      </p>
                    </div>
                    <div className="p-3 sm:p-3.5 border-r border-white/10">
                      <p className="text-[11px] text-[#8D929C]">Issues / Warnings</p>
                      <p className="mt-1 font-display font-bold text-xl text-[#F87171] tabular-nums">
                        {selected.checkBreakdown.failed}
                      </p>
                    </div>
                    <div className="p-3 sm:p-3.5">
                      <p className="text-[11px] text-[#8D929C]">Total Findings</p>
                      <p className="mt-1 font-display font-bold text-xl text-white tabular-nums">
                        {selected.findings.length}
                      </p>
                    </div>
                  </div>

                  {selected.categories.length > 0 && (
                    <div className="border-t border-white/10 pt-4">
                      <button
                        type="button"
                        onClick={() => setShowCategories((prev) => !prev)}
                        className="inline-flex items-center gap-2 text-xs font-semibold text-white hover:text-[#FFA756] cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${
                            showCategories ? 'rotate-180' : ''
                          }`}
                        />
                        <span>
                          {showCategories ? 'Hide' : 'View'} full category check breakdown (
                          {selected.categories.length})
                        </span>
                      </button>

                      {showCategories && (
                        <div className="mt-4 space-y-4">
                          {selected.categories.map((cat) => (
                            <div
                              key={cat.category}
                              className="border border-white/10 rounded-[10px] overflow-hidden"
                            >
                              <div className="px-4 py-2.5 bg-[#0E1015] border-b border-white/10 flex items-center justify-between text-xs font-semibold text-white">
                                <span>{cat.title}</span>
                                <span className="text-[#8D929C] font-normal tabular-nums">
                                  {cat.passedCount} passed · {cat.issueCount} issue(s)
                                </span>
                              </div>
                              <div className="divide-y divide-white/8">
                                {cat.items.map((item) => (
                                  <div
                                    key={item.key}
                                    className="px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                  >
                                    <div>
                                      <span className="font-medium text-white">
                                        {item.label}
                                      </span>
                                      <p className="text-[#9CA3AF] mt-0.5">{item.summary}</p>
                                    </div>
                                    <span
                                      className={`text-[11px] font-mono font-semibold shrink-0 ${
                                        item.status === 'pass'
                                          ? 'text-[#34D399]'
                                          : item.status === 'fail'
                                          ? 'text-[#F87171]'
                                          : item.status === 'warning'
                                          ? 'text-[#FBBF24]'
                                          : 'text-[#8D929C]'
                                      }`}
                                    >
                                      {item.status.toUpperCase()}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Completed Findings & Plain-Language Guidance */}
            {selected.workflowStatus === 'Report generated' && (
              <div className="bg-[#13151B] border border-white/10 rounded-[12px] overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#F47B20] shrink-0" />
                    <h3 className="font-display font-semibold text-base text-white">
                      Assessment Findings &amp; Practical Guidance ({selected.findings.length})
                    </h3>
                  </div>
                </div>

                {selected.findings.length === 0 ? (
                  <div className="p-6 sm:p-8 text-center space-y-2">
                    <ShieldCheck className="w-7 h-7 text-[#34D399] mx-auto" />
                    <p className="font-display font-semibold text-sm text-white">
                      No open external findings observed
                    </p>
                    <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
                      Download the full PDF security report above for your documentation and audit
                      records.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/8">
                    {selected.findings.map((f) => {
                      const guidance = getPlainThreatGuidance(f);
                      return (
                        <div key={f.id} className="p-4 sm:p-6 space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <SeverityIndicator severity={f.severity} />
                            <span className="font-mono text-[11px] text-[#8D929C]">
                              {guidance.urgencyPlain}
                            </span>
                          </div>

                          <h4 className="font-display font-bold text-sm text-white">
                            {f.title}
                          </h4>

                          <div className="p-3.5 sm:p-4 rounded-[10px] bg-[#F47B20]/10 border border-[#F47B20]/25 space-y-2">
                            <p className="text-xs text-[#E5E7EB] leading-relaxed">
                              <span className="font-semibold text-[#FFA756]">In simple terms: </span>
                              {guidance.whatItMeans}
                            </p>
                            <p className="text-xs text-[#E5E7EB] leading-relaxed">
                              <span className="font-semibold text-[#FFA756]">
                                What you should do:{' '}
                              </span>
                              {guidance.whatToDo}
                            </p>
                            <p className="text-[11px] text-[#9CA3AF]">
                              Who handles this: {guidance.whoShouldHelp}
                            </p>
                          </div>

                          <pre className="p-3 rounded-[8px] bg-[#0B0C0F] border border-white/10 text-[11px] font-mono text-[#E5E7EB] whitespace-pre-wrap break-all overflow-x-auto">
                            {f.evidence}
                          </pre>

                          <p className="text-xs text-[#D4D7DF]">
                            <span className="font-semibold text-white">Developer fix note: </span>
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
        </div>
      ) : null}
    </div>
  );
}
