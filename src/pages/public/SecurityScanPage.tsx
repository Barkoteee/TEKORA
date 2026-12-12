import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../client/AuthContext.tsx';
import { apiRequest, downloadAuthenticatedPdf } from '../../client/api.ts';
import { ONE_TIME_SCAN_PRICE_ETB, OneTimeScanOrder } from '../../shared/types.ts';

interface SecurityScanPageProps {
  navigate: (to: string) => void;
}

interface DraftOrderState {
  step: 1 | 2 | 3 | 4 | 5;
  websiteUrl: string;
  businessName: string;
  contactEmail: string;
  additionalInfo: string;
  authorizationConfirmed: boolean;
  idempotencyKey: string;
  createdOrderId?: string;
}

const DRAFT_STORAGE_KEY = 'tekora_onetime_order_draft_v1';

function makeClientIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ots_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function loadDraft(): DraftOrderState {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DraftOrderState>;
      const rawStep =
        parsed.step && [1, 2, 3, 4, 5].includes(parsed.step)
          ? (parsed.step as 1 | 2 | 3 | 4 | 5)
          : 1;
      return {
        step: rawStep === 5 && !parsed.createdOrderId ? 1 : rawStep,
        websiteUrl: parsed.websiteUrl || '',
        businessName: parsed.businessName || '',
        contactEmail: parsed.contactEmail || '',
        additionalInfo: parsed.additionalInfo || '',
        authorizationConfirmed: Boolean(parsed.authorizationConfirmed),
        idempotencyKey: parsed.idempotencyKey || makeClientIdempotencyKey(),
        createdOrderId: parsed.createdOrderId,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    step: 1,
    websiteUrl: '',
    businessName: '',
    contactEmail: '',
    additionalInfo: '',
    authorizationConfirmed: false,
    idempotencyKey: makeClientIdempotencyKey(),
  };
}

const SUPPORTED_CHECKS = [
  {
    num: '01',
    title: 'SSL/TLS configuration',
    desc: 'Verifies HTTPS encryption, certificate trust chains, expiration dates, TLS protocol versions, and automatic HTTP-to-HTTPS redirection.',
  },
  {
    num: '02',
    title: 'HTTP security headers',
    desc: 'Inspects Strict-Transport-Security (HSTS), Content-Security-Policy (CSP), X-Frame-Options, X-Content-Type-Options, and Referrer-Policy.',
  },
  {
    num: '03',
    title: 'DNS security',
    desc: 'Checks published SPF, DMARC, and CAA DNS policies that reduce email spoofing and unauthorized certificate issuance risks.',
  },
  {
    num: '04',
    title: 'Cookie security',
    desc: 'Inspects Set-Cookie response flags to verify whether session and browser cookies enforce Secure, HttpOnly, and SameSite protections.',
  },
  {
    num: '05',
    title: 'Technology information exposure',
    desc: 'Checks passive HTTP response headers (Server, X-Powered-By) and HTML meta generator tags for disclosed platform or version strings.',
  },
  {
    num: '06',
    title: 'Publicly exposed resources',
    desc: 'Safely tests whether sensitive setup files (/.env, /.git/HEAD), open folder listings, or unbundled JS source maps are accidentally readable.',
  },
  {
    num: '07',
    title: 'Known vulnerability intelligence where supported',
    desc: 'When exact server or CMS versions appear in passive public banners, matches them conservatively against tracked outdated/CVE advisories.',
  },
];

const DELIVERABLES = [
  'Security assessment summary.',
  'Findings classified by severity.',
  'Technical evidence.',
  'Potential business impact.',
  'Recommended fixes.',
  'Professional PDF report.',
];

const HOW_IT_WORKS_STEPS = [
  { num: '1', title: 'Submit your website.' },
  { num: '2', title: 'Confirm ownership or authorization.' },
  { num: '3', title: 'Complete payment.' },
  { num: '4', title: 'TEKORA performs the assessment.' },
  { num: '5', title: 'Receive your security report.' },
];

export function SecurityScanPage({ navigate }: SecurityScanPageProps) {
  const { isAuthenticated, user } = useAuth();
  const [draft, setDraft] = useState<DraftOrderState>(() => loadDraft());
  const [activeOrder, setActiveOrder] = useState<OneTimeScanOrder | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [payRefInput, setPayRefInput] = useState('');
  const [payNoteInput, setPayNoteInput] = useState('');
  const [busy, setBusy] = useState<'create' | 'payref' | 'refresh' | 'pdf' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Persist draft across login/register redirects
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage errors
    }
  }, [draft]);

  // Smooth scroll when navigated to /security-scan#how-it-works
  useEffect(() => {
    if (window.location.hash === '#how-it-works') {
      const el = document.getElementById('how-it-works');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 80);
      }
    }
  }, []);

  // Auto-populate email from signed-in account if blank, and recover invalid unauthenticated/stale step states
  useEffect(() => {
    if (isAuthenticated && user) {
      setDraft((prev) => {
        const nextEmail = prev.contactEmail || user.email;
        const nextStep =
          prev.step === 3 && prev.websiteUrl.trim() && prev.authorizationConfirmed ? 4 : prev.step;
        if (nextEmail === prev.contactEmail && nextStep === prev.step) return prev;
        return { ...prev, contactEmail: nextEmail, step: nextStep };
      });
    } else {
      setActiveOrder(null);
      setDraft((prev) => {
        if (prev.step === 5) {
          return {
            step: 1,
            websiteUrl: '',
            businessName: '',
            contactEmail: '',
            additionalInfo: '',
            authorizationConfirmed: false,
            idempotencyKey: makeClientIdempotencyKey(),
            createdOrderId: undefined,
          };
        }
        if (prev.step === 4) {
          return {
            ...prev,
            createdOrderId: undefined,
            step: prev.websiteUrl.trim() && prev.authorizationConfirmed ? 3 : 1,
          };
        }
        return prev;
      });
    }
  }, [isAuthenticated, user]);

  // Load created order if stored in draft; recover to Step 1 if unavailable
  useEffect(() => {
    if (isAuthenticated && draft.createdOrderId) {
      let cancelled = false;
      setOrderLoading(true);
      apiRequest<{ order: OneTimeScanOrder }>(`/api/one-time-orders/${draft.createdOrderId}`)
        .then((res) => {
          if (cancelled) return;
          setActiveOrder(res.order);
          if (res.order.paymentReference) {
            setPayRefInput((prev) => prev || res.order.paymentReference || '');
          }
          if (res.order.workflowStatus !== 'Awaiting payment') {
            setDraft((prev) => (prev.step < 5 ? { ...prev, step: 5 } : prev));
          }
        })
        .catch(() => {
          if (cancelled) return;
          setActiveOrder(null);
          setDraft((prev) => ({
            ...prev,
            createdOrderId: undefined,
            idempotencyKey: makeClientIdempotencyKey(),
            step: prev.step === 5 ? 1 : prev.step,
          }));
        })
        .finally(() => {
          if (!cancelled) setOrderLoading(false);
        });
      return () => {
        cancelled = true;
      };
    } else if (isAuthenticated && draft.step === 5 && !draft.createdOrderId) {
      setDraft((prev) => ({ ...prev, step: 1 }));
    }
  }, [isAuthenticated, draft.createdOrderId, draft.step]);

  // Poll order status automatically while scan is queued/running
  useEffect(() => {
    if (!isAuthenticated || !activeOrder) return;
    const isRunning =
      activeOrder.workflowStatus === 'Scan queued' ||
      activeOrder.workflowStatus === 'Scanning' ||
      activeOrder.workflowStatus === 'Analyzing findings';
    if (!isRunning) return;

    const timer = setInterval(async () => {
      try {
        const res = await apiRequest<{ order: OneTimeScanOrder }>(
          `/api/one-time-orders/${activeOrder.id}`
        );
        setActiveOrder(res.order);
      } catch {
        // ignore transient poll error
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [isAuthenticated, activeOrder?.id, activeOrder?.workflowStatus]);

  const scrollToOrderForm = () => {
    const el = document.getElementById('order-scan');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const urlVal = draft.websiteUrl.trim();
    if (!urlVal) {
      setError('Please enter your website URL (for example, https://example.et).');
      return;
    }
    try {
      const normalized = urlVal.includes('://') ? urlVal : `https://${urlVal}`;
      const u = new URL(normalized);
      if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) {
        setError('Please enter a valid public domain URL.');
        return;
      }
    } catch {
      setError('Please enter a valid website URL.');
      return;
    }
    if (draft.businessName.trim().length < 2) {
      setError('Please enter your business or organization name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.contactEmail.trim())) {
      setError('Please enter a valid contact email address.');
      return;
    }
    setDraft((prev) => ({ ...prev, step: 2 }));
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!draft.authorizationConfirmed) {
      setError(
        'You must confirm website ownership or explicit owner authorization before proceeding.'
      );
      return;
    }
    setDraft((prev) => ({ ...prev, step: isAuthenticated ? 4 : 3 }));
  };

  const handlePlaceOrder = async () => {
    setError('');
    setNotice('');
    setBusy('create');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder; deduplicated?: boolean }>(
        '/api/one-time-orders',
        {
          method: 'POST',
          body: JSON.stringify({
            websiteUrl: draft.websiteUrl,
            businessName: draft.businessName,
            contactEmail: draft.contactEmail,
            additionalInfo: draft.additionalInfo,
            authorizationConfirmed: draft.authorizationConfirmed,
            idempotencyKey: draft.idempotencyKey,
          }),
        }
      );
      setActiveOrder(res.order);
      setDraft((prev) => ({ ...prev, createdOrderId: res.order.id, step: 4 }));
      setNotice(
        res.deduplicated
          ? `Resumed active order ${res.order.referenceCode}. Complete payment confirmation below.`
          : `Order ${res.order.referenceCode} created for ${ONE_TIME_SCAN_PRICE_ETB.toLocaleString()} ETB. Follow payment instructions below.`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to submit one-time scan order.');
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitPaymentRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setError('');
    setNotice('');
    setBusy('payref');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/one-time-orders/${activeOrder.id}/payment-reference`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            paymentReference: payRefInput,
            paymentNote: payNoteInput,
          }),
        }
      );
      setActiveOrder(res.order);
      setDraft((prev) => ({ ...prev, step: 5 }));
      setNotice(
        'Payment reference recorded. Once a TEKORA administrator verifies receipt of 4,500 ETB, your scan will begin.'
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to submit payment reference.');
    } finally {
      setBusy(null);
    }
  };

  const handleRefreshStatus = async () => {
    if (!activeOrder) return;
    setBusy('refresh');
    try {
      const res = await apiRequest<{ order: OneTimeScanOrder }>(
        `/api/one-time-orders/${activeOrder.id}`
      );
      setActiveOrder(res.order);
    } catch (err: any) {
      setError(err?.message || 'Unable to refresh order status.');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeOrder) return;
    setError('');
    setBusy('pdf');
    try {
      await downloadAuthenticatedPdf(
        `/api/one-time-orders/${activeOrder.id}/pdf`,
        `tekora-${activeOrder.referenceCode.toLowerCase()}-security-report.pdf`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to download PDF report.');
    } finally {
      setBusy(null);
    }
  };

  const startFreshDraft = () => {
    const fresh: DraftOrderState = {
      step: 1,
      websiteUrl: '',
      businessName: '',
      contactEmail: user?.email || '',
      additionalInfo: '',
      authorizationConfirmed: false,
      idempotencyKey: makeClientIdempotencyKey(),
    };
    setActiveOrder(null);
    setPayRefInput('');
    setPayNoteInput('');
    setNotice('');
    setError('');
    setDraft(fresh);
  };

  const stepLabels = [
    { num: 1, label: 'Website Info' },
    { num: 2, label: 'Authorization' },
    { num: 3, label: 'Account Sign-In' },
    { num: 4, label: '4,500 ETB Payment' },
    { num: 5, label: 'Scan & Report' },
  ];

  return (
    <div>
      {/* 1. Hero Section */}
      <section className="bg-tekora-hero-glow text-white py-10 sm:py-14 md:py-24 px-4 sm:px-6 md:px-12 xl:px-16">
        <div className="w-full max-w-[1680px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-mono font-semibold tracking-[0.06em] text-[#F47B20]">
              Professional Website Security Scan
            </p>
            <h1 className="mt-2 sm:mt-3 font-hero font-bold text-[clamp(1.85rem,4.5vw,3rem)] md:text-5xl tracking-[-0.02em] text-white text-balance leading-[1.1] md:leading-[1.08]">
              Know Your Website&apos;s Security Weaknesses.
            </h1>
            <p className="mt-3.5 sm:mt-5 text-sm sm:text-base md:text-lg text-[#D4D7DF] leading-relaxed max-w-2xl">
              A professional external website security assessment with a detailed report and
              practical recommendations.
            </p>

            <div className="mt-5 sm:mt-7 inline-flex items-baseline gap-2.5 sm:gap-3 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-[10px] bg-white/6 border border-white/12">
              <span className="font-display font-bold text-xl sm:text-2xl md:text-3xl text-white tabular-nums">
                4,500 ETB
              </span>
              <span className="text-xs sm:text-sm text-[#D1D5DB]">— One-time payment</span>
            </div>

            <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={scrollToOrderForm}
                className="group btn-tekora inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 sm:px-6 sm:py-3.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer whitespace-nowrap shadow-[0_12px_32px_rgba(244,123,32,0.25)]"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
              <a
                href="#how-it-works"
                onClick={(e) => {
                  e.preventDefault();
                  const el = document.getElementById('how-it-works');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="min-h-[36px] inline-flex items-center text-sm font-semibold text-white border-b border-white/30 hover:border-[#F47B20] hover:text-[#FFA756] pb-0.5 transition-colors"
              >
                Learn How It Works
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#14161B] border border-white/10 rounded-[14px] p-5 sm:p-7 space-y-3.5 sm:space-y-4">
            <h2 className="font-display font-bold text-base text-white">
              What the customer receives
            </h2>
            <ul className="space-y-2.5 sm:space-y-3 text-sm text-[#D1D5DB]">
              {DELIVERABLES.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-3.5 sm:pt-4 border-t border-white/10 text-xs text-[#9CA3AF] leading-relaxed">
              No monthly subscription required. Pay once per website assessment and access your PDF
              security report inside your TEKORA workspace.
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive 5-Step Customer Order Workflow */}
      <section id="order-scan" className="py-10 sm:py-16 px-4 sm:px-6 md:px-12 xl:px-16 bg-white border-b border-[#EAEAEA]">
        <div className="w-full max-w-[1040px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-6 sm:mb-8">
            <div>
              <p className="text-xs font-mono font-semibold text-[#DD6412]">Order Workflow</p>
              <h2 className="mt-1 sm:mt-1.5 font-display font-bold text-xl sm:text-2xl md:text-3xl text-[#202124]">
                Request Your One-Time Security Scan
              </h2>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-[#777777]">Assessment Fee</p>
              <p className="font-display font-bold text-base sm:text-lg text-[#202124] tabular-nums">
                4,500 ETB (One-time)
              </p>
            </div>
          </div>

          {/* Step Indicator */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-6 sm:mb-8">
            {stepLabels.map((st) => {
              const current = draft.step === st.num;
              const completed = draft.step > st.num;
              const canJumpBack =
                (st.num === 1 && (draft.step > 1 || Boolean(activeOrder))) ||
                (st.num < draft.step && !activeOrder && st.num !== 3);
              return (
                <button
                  key={st.num}
                  type="button"
                  disabled={!canJumpBack}
                  onClick={() => {
                    if (st.num === 1 && activeOrder) {
                      startFreshDraft();
                      return;
                    }
                    if (canJumpBack) {
                      setError('');
                      setDraft((prev) => ({ ...prev, step: st.num as 1 | 2 | 3 | 4 | 5 }));
                    }
                  }}
                  className={`${
                    st.num === 5 ? 'col-span-2 sm:col-span-1' : ''
                  } min-h-[42px] px-3 py-2 sm:py-2.5 rounded-[10px] border text-xs flex items-center gap-2 text-left transition-colors ${
                    current
                      ? 'bg-[#111215] border-[#111215] text-white font-semibold'
                      : completed
                      ? 'bg-[#FFF8F2] border-[#F4C49C] text-[#C85A0D] font-medium hover:border-[#F47B20] cursor-pointer'
                      : 'bg-[#FAFAF9] border-[#EAEAEA] text-[#777777] cursor-default'
                  }`}
                >
                  <span className="font-mono tabular-nums shrink-0">0{st.num}</span>
                  <span className="truncate">{st.label}</span>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="mb-5 sm:mb-6 p-3.5 rounded-[10px] bg-[#D94B4B]/10 border border-[#D94B4B]/25 text-xs text-[#D94B4B] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="mb-5 sm:mb-6 p-3.5 rounded-[10px] bg-[#269B69]/10 border border-[#269B69]/25 text-xs text-[#1B774F] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <div className="bg-[#FAFAF9] border border-[#EAEAEA] rounded-[14px] p-4 sm:p-6 md:p-8">
            {/* STEP 1: Website Info */}
            {draft.step === 1 && (
              <form onSubmit={handleStep1Next} className="space-y-5">
                <div>
                  <h3 className="font-display font-bold text-lg text-[#202124]">
                    Step 1 — Website &amp; Business Information
                  </h3>
                  <p className="mt-1 text-xs text-[#777777]">
                    Provide the website URL you want assessed and where TEKORA should contact you.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-medium text-[#202124] mb-1.5">
                      Website URL *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.websiteUrl}
                      onChange={(e) => setDraft({ ...draft, websiteUrl: e.target.value })}
                      placeholder="https://yourbusiness.et"
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm font-mono focus:outline-none focus:border-[#F47B20]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#202124] mb-1.5">
                      Business / Organization Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.businessName}
                      onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
                      placeholder="Abay Trading PLC"
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm focus:outline-none focus:border-[#F47B20]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Contact Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={draft.contactEmail}
                    onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                    placeholder="security@yourbusiness.et"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Additional Information (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.additionalInfo}
                    onChange={(e) => setDraft({ ...draft, additionalInfo: e.target.value })}
                    placeholder="Pre-launch check, specific concerns, or preferred time window..."
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm focus:outline-none focus:border-[#F47B20]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
                  >
                    <span>Continue to Authorization</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2: Mandatory Authorization Confirmation */}
            {draft.step === 2 && (
              <form onSubmit={handleStep2Next} className="space-y-5">
                <div>
                  <h3 className="font-display font-bold text-lg text-[#202124]">
                    Step 2 — Ownership &amp; Authorization Confirmation
                  </h3>
                  <p className="mt-1 text-xs text-[#777777]">
                    TEKORA only inspects websites when domain ownership or explicit owner
                    authorization has been confirmed.
                  </p>
                </div>

                <div className="p-4 rounded-[10px] bg-white border border-[#EAEAEA] text-xs space-y-1.5">
                  <p>
                    <span className="text-[#777777]">Target Website: </span>
                    <span className="font-mono font-semibold text-[#202124]">
                      {draft.websiteUrl}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#777777]">Organization: </span>
                    <span className="font-medium text-[#202124]">{draft.businessName}</span>
                  </p>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-[10px] bg-white border border-[#F4C49C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.authorizationConfirmed}
                    onChange={(e) =>
                      setDraft({ ...draft, authorizationConfirmed: e.target.checked })
                    }
                    className="mt-1 accent-[#F47B20]"
                  />
                  <span className="text-sm text-[#202124] leading-relaxed font-medium">
                    I confirm that I own this website or have explicit authorization from its owner
                    to request this security assessment.
                  </span>
                </label>

                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, step: 1 })}
                    className="px-4 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-xs font-medium text-[#555555] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={!draft.authorizationConfirmed}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {/* STEP 3: Reuse Existing TEKORA Auth */}
            {draft.step === 3 && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display font-bold text-lg text-[#202124]">
                    Step 3 — Sign In or Create Your TEKORA Account
                  </h3>
                  <p className="mt-1 text-xs text-[#777777]">
                    Sign in to link this order and receive your downloadable PDF report in your
                    workspace. Your entered website details are saved automatically.
                  </p>
                </div>

                {isAuthenticated && user ? (
                  <div className="p-4 rounded-[10px] bg-white border border-[#269B69]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#1B774F]">
                        Signed in as {user.name}
                      </p>
                      <p className="text-xs text-[#555555]">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, step: 4 })}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                    >
                      <span>Proceed to Order Summary</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-5 rounded-[12px] bg-white border border-[#EAEAEA] flex flex-col justify-between gap-4">
                      <div>
                        <h4 className="font-display font-semibold text-sm text-[#202124]">
                          Already have a TEKORA account?
                        </h4>
                        <p className="mt-1 text-xs text-[#777777]">
                          Sign in and return directly here to complete your 4,500 ETB order.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/login?redirect=/security-scan')}
                        className="w-full py-2.5 px-4 rounded-[10px] bg-[#111215] hover:bg-[#23252A] text-white text-xs font-semibold cursor-pointer"
                      >
                        Sign In to Continue
                      </button>
                    </div>

                    <div className="p-5 rounded-[12px] bg-white border border-[#EAEAEA] flex flex-col justify-between gap-4">
                      <div>
                        <h4 className="font-display font-semibold text-sm text-[#202124]">
                          New to TEKORA?
                        </h4>
                        <p className="mt-1 text-xs text-[#777777]">
                          Create a customer workspace in seconds—no monthly plan needed to order a
                          one-time scan.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/register?redirect=/security-scan')}
                        className="w-full py-2.5 px-4 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                      >
                        Create Account to Continue
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex justify-start">
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, step: 2 })}
                    className="px-4 py-2 rounded-[10px] border border-[#EAEAEA] bg-white text-xs font-medium text-[#555555] cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: Create Order & Payment (4,500 ETB) */}
            {draft.step === 4 && (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display font-bold text-lg text-[#202124]">
                    Step 4 — Confirm Order &amp; Complete Payment (4,500 ETB)
                  </h3>
                  <p className="mt-1 text-xs text-[#777777]">
                    Review your details, place your one-time scan order, and submit your payment
                    reference for administrator verification.
                  </p>
                </div>

                {/* Order Summary Strip */}
                <div className="bg-white border border-[#EAEAEA] rounded-[12px] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EAEAEA]">
                    <div>
                      <p className="text-xs text-[#777777]">Service</p>
                      <p className="font-display font-bold text-sm text-[#202124]">
                        Professional One-Time Website Security Scan &amp; Report
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#777777]">One-time fee</p>
                      <p className="font-display font-bold text-xl text-[#DD6412] tabular-nums">
                        4,500 ETB
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-[#777777] block">Website</span>
                      <span className="font-mono font-medium text-[#202124] break-all">
                        {activeOrder?.normalizedUrl || draft.websiteUrl}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#777777] block">Business</span>
                      <span className="font-medium text-[#202124]">
                        {activeOrder?.businessName || draft.businessName}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#777777] block">Authorization</span>
                      <span className="font-medium text-[#1B774F] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> Confirmed by owner / representative
                      </span>
                    </div>
                  </div>
                </div>

                {!activeOrder ? (
                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, step: 2 })}
                      className="min-h-[44px] px-4 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-xs font-medium text-[#555555] cursor-pointer"
                    >
                      Edit Details
                    </button>
                    <button
                      type="button"
                      disabled={busy === 'create' || !isAuthenticated}
                      onClick={handlePlaceOrder}
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 sm:px-6 sm:py-3.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer text-center"
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span>
                        {busy === 'create'
                          ? 'Creating Order...'
                          : 'Place Order & View Payment Details (4,500 ETB)'}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-white border border-[#F4C49C] rounded-[12px] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono font-semibold text-[#DD6412]">
                          Order {activeOrder.referenceCode}
                        </span>
                        <h4 className="font-display font-bold text-base text-[#202124]">
                          Payment Status: {activeOrder.paymentStatus}
                        </h4>
                      </div>
                      <span className="text-xs font-mono font-semibold text-[#202124] tabular-nums">
                        {activeOrder.priceEtb.toLocaleString()} ETB Due
                      </span>
                    </div>

                    <div className="p-4 rounded-[10px] bg-[#FFF8F2] border border-[#F4C49C]/70 text-xs text-[#202124] space-y-1.5 leading-relaxed">
                      <p className="font-semibold">Bank Transfer / Telebirr Settlement Instructions</p>
                      <p>
                        Transfer <span className="font-semibold">4,500 ETB</span> referencing order{' '}
                        <span className="font-mono font-semibold">{activeOrder.referenceCode}</span>
                        , then submit your bank or Telebirr transaction reference below. Scanning
                        begins immediately after TEKORA administrator payment confirmation.
                      </p>
                    </div>

                    <form onSubmit={handleSubmitPaymentRef} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#202124] mb-1">
                            Transfer / Receipt Reference *
                          </label>
                          <input
                            type="text"
                            required
                            value={payRefInput}
                            onChange={(e) => setPayRefInput(e.target.value)}
                            placeholder="e.g. CBE-FT26341902 / Telebirr TXN"
                            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-xs font-mono focus:outline-none focus:border-[#F47B20]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#202124] mb-1">
                            Payment Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={payNoteInput}
                            onChange={(e) => setPayNoteInput(e.target.value)}
                            placeholder="Bank name or sender name"
                            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-xs focus:outline-none focus:border-[#F47B20]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, step: 5 })}
                          className="text-xs font-medium text-[#555555] hover:text-[#202124] cursor-pointer"
                        >
                          Skip to Order Status →
                        </button>
                        <button
                          type="submit"
                          disabled={busy === 'payref'}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          <span>
                            {busy === 'payref'
                              ? 'Submitting Reference...'
                              : 'Submit Payment Reference'}
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* STEP 5: Live Scan Processing & PDF Delivery */}
            {draft.step === 5 && !activeOrder && (
              <div className="py-8 text-center space-y-4">
                {orderLoading ? (
                  <p className="text-sm text-[#555555]">
                    Loading your one-time scan order details...
                  </p>
                ) : (
                  <>
                    <p className="text-sm font-medium text-[#202124]">
                      No active scan order is loaded in this session.
                    </p>
                    <p className="text-xs text-[#777777]">
                      Start a new 4,500 ETB website security scan request below.
                    </p>
                    <button
                      type="button"
                      onClick={startFreshDraft}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                    >
                      <span>Open Website Scan Form (Step 1)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            )}
            {draft.step === 5 && activeOrder && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EAEAEA]">
                  <div>
                    <span className="text-xs font-mono font-semibold text-[#DD6412]">
                      {activeOrder.referenceCode}
                    </span>
                    <h3 className="mt-1 font-display font-bold text-lg text-[#202124]">
                      Current Status: {activeOrder.workflowStatus}
                    </h3>
                    <p className="text-xs text-[#777777] font-mono mt-0.5">
                      {activeOrder.normalizedUrl} · {activeOrder.priceEtb.toLocaleString()} ETB
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy === 'refresh'}
                      onClick={handleRefreshStatus}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#EAEAEA] bg-white text-xs font-medium text-[#202124] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh Status</span>
                    </button>
                    {activeOrder.workflowStatus === 'Report generated' && (
                      <button
                        type="button"
                        disabled={busy === 'pdf'}
                        onClick={handleDownloadPdf}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{busy === 'pdf' ? 'Downloading...' : 'Download PDF Report'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Stage Pipeline */}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                  {[
                    'Order received',
                    'Awaiting payment',
                    'Payment confirmed',
                    'Scan queued',
                    'Scanning',
                    'Report generated',
                  ].map((stage, idx) => {
                    const orderStages = [
                      'Order received',
                      'Awaiting payment',
                      'Payment confirmed',
                      'Scan queued',
                      'Scanning',
                      'Analyzing findings',
                      'Report generated',
                    ];
                    const activeIdx = orderStages.indexOf(activeOrder.workflowStatus);
                    const stageIdx =
                      stage === 'Scanning' && activeOrder.workflowStatus === 'Analyzing findings'
                        ? activeIdx
                        : orderStages.indexOf(stage);
                    const reached = activeIdx >= stageIdx && activeIdx !== -1;

                    return (
                      <div
                        key={stage}
                        className={`p-3 rounded-[10px] border ${
                          reached
                            ? 'bg-white border-[#F47B20] text-[#202124] font-semibold'
                            : 'bg-white/60 border-[#EAEAEA] text-[#8D929C]'
                        }`}
                      >
                        <span className="block text-[10px] font-mono text-[#DD6412]">
                          0{idx + 1}
                        </span>
                        <span className="block mt-1 leading-tight">{stage}</span>
                      </div>
                    );
                  })}
                </div>

                {activeOrder.paymentStatus === 'Awaiting payment' && (
                  <div className="p-4 rounded-[10px] bg-white border border-[#EAEAEA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Clock className="w-4 h-4 text-[#DD6412] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-[#202124]">
                          {activeOrder.paymentReference
                            ? `Transfer reference "${activeOrder.paymentReference}" submitted.`
                            : 'Waiting for 4,500 ETB payment submission & confirmation.'}
                        </p>
                        <p className="text-[#777777] mt-0.5">
                          An administrator confirms payment receipt before executing your website
                          scan.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, step: 4 })}
                      className="text-xs font-semibold text-[#DD6412] hover:underline cursor-pointer shrink-0"
                    >
                      Update Payment Info
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <button
                    type="button"
                    onClick={startFreshDraft}
                    className="text-xs font-medium text-[#555555] hover:text-[#202124] cursor-pointer"
                  >
                    Order Another Website Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app/one-time-scans')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#111215] hover:bg-[#23252A] text-white text-xs font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#F47B20]" />
                    <span>Open One-Time Security Scans Dashboard</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. What We Assess */}
      <section className="py-10 sm:py-16 md:py-20 px-4 sm:px-6 md:px-12 xl:px-16 bg-[#FAFAF9]">
        <div className="w-full max-w-[1680px] mx-auto">
          <div className="max-w-2xl mb-6 sm:mb-12">
            <p className="text-xs font-mono font-semibold text-[#DD6412]">Supported Security Checks</p>
            <h2 className="mt-1.5 sm:mt-2 font-display font-bold text-xl sm:text-2xl md:text-3xl text-[#202124]">
              What we assess
            </h2>
            <p className="mt-2.5 sm:mt-3 text-sm text-[#555555] leading-relaxed">
              Every check performed during the 4,500 ETB one-time scan inspects live, verifiable
              external evidence without modifying your website.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {SUPPORTED_CHECKS.map((chk) => (
              <div
                key={chk.num}
                className="bg-white border border-[#EAEAEA] rounded-[12px] p-4 sm:p-6 space-y-2"
              >
                <p className="text-xs font-mono font-semibold text-[#DD6412]">{chk.num}.</p>
                <h3 className="font-display font-bold text-base text-[#202124]">{chk.title}</h3>
                <p className="text-sm text-[#555555] leading-relaxed">{chk.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. How It Works + Important Limitations */}
      <section id="how-it-works" className="py-10 sm:py-16 md:py-20 px-4 sm:px-6 md:px-12 xl:px-16 bg-[#111215] text-white">
        <div className="w-full max-w-[1680px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-7">
            <p className="text-xs font-mono font-semibold text-[#F47B20]">Simple 5-Step Process</p>
            <h2 className="mt-1.5 sm:mt-2 font-display font-bold text-xl sm:text-2xl md:text-3xl text-white">
              How it works
            </h2>
            <div className="mt-5 sm:mt-8 space-y-3 sm:space-y-4">
              {HOW_IT_WORKS_STEPS.map((st) => (
                <div
                  key={st.num}
                  className="flex items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-[12px] bg-[#17191E] border border-white/10"
                >
                  <span className="w-8 h-8 rounded-[8px] bg-[#F47B20] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {st.num}
                  </span>
                  <span className="font-display font-semibold text-sm md:text-base text-white">
                    {st.title}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#17191E] border border-white/10 rounded-[14px] p-5 sm:p-7 space-y-4 sm:space-y-5">
            <div className="flex items-center gap-2.5 text-sm font-display font-bold text-white">
              <Lock className="w-4 h-4 text-[#F47B20]" />
              <h2>Important limitations</h2>
            </div>
            <p className="text-sm text-[#D1D5DB] leading-relaxed">
              This service is an external website security assessment, not a full penetration test or
              a guarantee that a website is completely secure.
            </p>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              TEKORA inspects publicly reachable HTTPS, headers, DNS records, exposed setup files,
              cookies, and observable technology banners under your confirmed authorization. It does
              not perform authenticated testing, brute-force attacks, or source-code auditing.
            </p>
            <div className="pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={scrollToOrderForm}
                className="w-full min-h-[44px] py-3 px-5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
              >
                Start Your 4,500 ETB Scan Order
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
