import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  Globe,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

const BUSINESS_TYPES = [
  'Web Development Agency',
  'Financial / Fintech',
  'E-Commerce & Retail',
  'Healthcare & Clinics',
  'Education & University',
  'SaaS / Technology',
  'Logistics & Trade',
  'Hospitality & Travel',
  'Non-Profit / NGO',
  'Corporate / Enterprise',
  'Other',
];

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function normalizeUrlPreview(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function AssessmentRequestPage({ navigate }: { navigate: (to: string) => void }) {
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [businessType, setBusinessType] = useState(BUSINESS_TYPES[0]);
  const [description, setDescription] = useState('');
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{
    referenceCode: string;
    status: string;
    normalizedUrl: string;
    createdAt: string;
  } | null>(null);

  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (companyName.trim().length < 2) {
      errs.companyName = 'Enter your company or organization name (minimum 2 characters).';
    }
    if (contactName.trim().length < 2) {
      errs.contactName = 'Enter the full name of the primary contact person.';
    }
    if (!isValidEmail(email)) {
      errs.email = 'Enter a valid business email address.';
    }
    if (phone.trim().length < 6) {
      errs.phone = 'Enter a valid phone number so TEKORA can confirm authorization.';
    }
    if (!normalizeUrlPreview(websiteUrl)) {
      errs.websiteUrl = 'Enter a valid public website URL (for example, https://yourcompany.com.et).';
    }
    if (!businessType.trim()) {
      errs.businessType = 'Select a business category.';
    }
    if (description.trim().length < 10) {
      errs.description = 'Describe your requested assessment scope (at least 10 characters).';
    }
    if (!authorizationConfirmed) {
      errs.authorizationConfirmed =
        'Confirm that your organization owns this domain or holds written authorization.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!validateForm()) return;

    const preparedUrl = normalizeUrlPreview(websiteUrl) || websiteUrl.trim();
    setSubmitting(true);
    try {
      const res = await fetch('/api/assessment-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          contactName: contactName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          websiteUrl: preparedUrl,
          businessType,
          description: description.trim(),
          authorizationConfirmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(data?.error || 'Unable to submit your assessment request right now.');
        return;
      }
      setSubmitted({
        referenceCode: data.referenceCode,
        status: data.status || 'New',
        normalizedUrl: data.normalizedUrl || preparedUrl,
        createdAt: data.createdAt || new Date().toISOString(),
      });
    } catch {
      setSubmitError('Network error while submitting request. Please check your connection and retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto">
          <p className="text-xs font-mono font-medium text-[#F47B20]">
            Website Security Assessment · Ethiopia
          </p>
          <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white max-w-3xl leading-[1.12]">
            Request an authorized website security assessment.
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A5AE] leading-relaxed max-w-2xl">
            Submit your organization and website details below. Every request is reviewed by
            TEKORA and domain authorization is verified before any passive security checks begin.
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-[#FAFAF9]">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Form or Confirmation */}
          <div className="lg:col-span-8 bg-white border border-[#EAEAEA] rounded-[12px] p-4 sm:p-6 md:p-8">
            {submitted ? (
              <div className="space-y-6">
                <div className="flex items-start gap-4 pb-6 border-b border-[#EAEAEA]">
                  <div className="w-11 h-11 rounded-[10px] bg-[#269B69]/12 text-[#269B69] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-mono font-medium text-[#269B69]">
                      Request Recorded · Status: {submitted.status}
                    </p>
                    <h2 className="mt-1 font-display font-bold text-2xl text-[#202124]">
                      Assessment Request Received
                    </h2>
                    <p className="mt-2 text-sm text-[#555555] leading-relaxed">
                      Thank you, {contactName}. Your request for{' '}
                      <span className="font-mono text-[#202124]">{submitted.normalizedUrl}</span> has
                      been stored under reference{' '}
                      <span className="font-mono font-semibold text-[#202124]">
                        {submitted.referenceCode}
                      </span>
                      .
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-[10px] bg-[#FAFAF9] border border-[#EAEAEA]">
                    <p className="text-xs text-[#777777]">Reference Code</p>
                    <p className="mt-1 font-mono font-semibold text-sm text-[#202124]">
                      {submitted.referenceCode}
                    </p>
                  </div>
                  <div className="p-4 rounded-[10px] bg-[#FAFAF9] border border-[#EAEAEA]">
                    <p className="text-xs text-[#777777]">Current Status</p>
                    <p className="mt-1 font-semibold text-sm text-[#DD6412]">{submitted.status}</p>
                  </div>
                  <div className="p-4 rounded-[10px] bg-[#FAFAF9] border border-[#EAEAEA]">
                    <p className="text-xs text-[#777777]">Submitted Date</p>
                    <p className="mt-1 font-mono text-xs text-[#202124]">
                      {new Date(submitted.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-[10px] bg-[#FFF4E9] border border-[#F47B20]/25 text-xs text-[#202124] leading-relaxed">
                  <strong className="font-semibold">No automated checks were run.</strong> A TEKORA
                  security analyst will contact you at <span className="font-mono">{email}</span> or{' '}
                  <span className="font-mono">{phone}</span> to verify written authorization and
                  confirm scope before starting the assessment.
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="px-5 py-2.5 rounded-[10px] bg-[#111215] hover:bg-[#24262B] text-white text-xs font-semibold cursor-pointer"
                  >
                    Return to Homepage
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(null);
                      setCompanyName('');
                      setContactName('');
                      setEmail('');
                      setPhone('');
                      setWebsiteUrl('');
                      setDescription('');
                      setAuthorizationConfirmed(false);
                      setFieldErrors({});
                    }}
                    className="px-5 py-2.5 rounded-[10px] border border-[#EAEAEA] hover:border-[#D0D0D0] text-xs font-medium text-[#202124] cursor-pointer"
                  >
                    Submit Another Request
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="pb-6 border-b border-[#EAEAEA]">
                  <h2 className="font-display font-bold text-xl text-[#202124]">
                    Assessment Scope & Organization Details
                  </h2>
                  <p className="mt-1 text-sm text-[#777777]">
                    All fields marked are reviewed by TEKORA before assessment scheduling.
                  </p>
                </div>

                {submitError && (
                  <div className="mt-5 p-4 rounded-[10px] bg-[#D94B4B]/8 border border-[#D94B4B]/25 text-xs text-[#D94B4B] flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Company / Organization Name
                      </label>
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Abyssinia Digital Solutions"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                      />
                      {fieldErrors.companyName && (
                        <p className="mt-1 text-xs text-[#D94B4B]">{fieldErrors.companyName}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Contact Person's Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Dawit Bekele"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                      />
                      {fieldErrors.contactName && (
                        <p className="mt-1 text-xs text-[#D94B4B]">{fieldErrors.contactName}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Business Email
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="security@company.com.et"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                      />
                      {fieldErrors.email && (
                        <p className="mt-1 text-xs text-[#D94B4B]">{fieldErrors.email}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+251 91 123 4567"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                      />
                      {fieldErrors.phone && (
                        <p className="mt-1 text-xs text-[#D94B4B]">{fieldErrors.phone}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Target Website URL
                      </label>
                      <input
                        type="url"
                        required
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        placeholder="https://yourcompany.com.et"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm font-mono text-[#202124] focus:outline-none focus:border-[#F47B20]"
                      />
                      {fieldErrors.websiteUrl && (
                        <p className="mt-1 text-xs text-[#D94B4B]">{fieldErrors.websiteUrl}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Business Type
                      </label>
                      <select
                        value={businessType}
                        onChange={(e) => setBusinessType(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] bg-white text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                      >
                        {BUSINESS_TYPES.map((bt) => (
                          <option key={bt} value={bt}>
                            {bt}
                          </option>
                        ))}
                      </select>
                      {fieldErrors.businessType && (
                        <p className="mt-1 text-xs text-[#D94B4B]">{fieldErrors.businessType}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#202124] mb-1.5">
                      Description of Requested Assessment
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the website(s), recent deployment changes, compliance goals, or specific external posture concerns you want TEKORA to assess..."
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm text-[#202124] focus:outline-none focus:border-[#F47B20]"
                    />
                    {fieldErrors.description && (
                      <p className="mt-1 text-xs text-[#D94B4B]">{fieldErrors.description}</p>
                    )}
                  </div>

                  <div>
                    <label className="flex items-start gap-3 p-4 rounded-[10px] bg-[#FAFAF9] border border-[#EAEAEA] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorizationConfirmed}
                        onChange={(e) => setAuthorizationConfirmed(e.target.checked)}
                        className="mt-0.5 accent-[#F47B20]"
                      />
                      <span className="text-xs text-[#202124] leading-relaxed">
                        I confirm that my organization owns this website or holds explicit written
                        authorization from the domain owner to request a non-intrusive passive
                        security assessment from TEKORA under our{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            navigate('/terms');
                          }}
                          className="font-semibold text-[#DD6412] hover:underline cursor-pointer"
                        >
                          Terms of Service &amp; Authorization Policy
                        </button>
                        .
                      </span>
                    </label>
                    {fieldErrors.authorizationConfirmed && (
                      <p className="mt-1.5 text-xs text-[#D94B4B]">
                        {fieldErrors.authorizationConfirmed}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    <p className="text-xs text-[#777777]">
                      No automated scanning occurs on form submission.
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <span>{submitting ? 'Submitting Request...' : 'Submit Assessment Request'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>

          {/* Side Guidance Column */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-[#EAEAEA] rounded-[12px] p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[10px] bg-[#FFF4E9] text-[#F47B20] flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <h3 className="font-display font-semibold text-base text-[#202124]">
                  Review & Authorization Flow
                </h3>
              </div>

              <div className="space-y-4 text-xs text-[#555555]">
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#202124]">1. Request Triage</p>
                    <p className="mt-0.5 leading-relaxed">
                      Requests enter TEKORA’s queue as <span className="font-mono">New</span>. No
                      probes or HTTP requests are issued automatically.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <FileCheck2 className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#202124]">2. Authorization Verification</p>
                    <p className="mt-0.5 leading-relaxed">
                      Our team confirms domain ownership or written client consent and documents the
                      approved scope.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Lock className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#202124]">3. Assessment & PDF Report</p>
                    <p className="mt-0.5 leading-relaxed">
                      TEKORA conducts the passive security checks, verifies findings, and delivers a
                      structured PDF security report with remediation guidance.
                    </p>
                  </div>
                </div>
              </div>
              <div className="pt-3 border-t border-[#EAEAEA]">
                <button
                  type="button"
                  onClick={() => navigate('/terms')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DD6412] hover:underline cursor-pointer"
                >
                  <span>Read Terms &amp; Authorization Consent Policy</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="bg-[#141519] text-white border border-white/10 rounded-[12px] p-6 space-y-3">
              <p className="text-xs font-mono text-[#F47B20]">Need direct assistance?</p>
              <h3 className="font-display font-semibold text-base text-white">
                Speak with TEKORA Ethiopia
              </h3>
              <p className="text-xs text-[#A1A5AE] leading-relaxed">
                Have questions about multi-site agency onboarding, government or enterprise vendor
                reviews, or ongoing monitoring retainers?
              </p>
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F47B20] hover:underline cursor-pointer"
              >
                <span>Contact TEKORA Team</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ContactPage({ navigate }: { navigate: (to: string) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (subject.trim().length < 3) {
      setError('Please enter a subject for your inquiry.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please provide at least 10 characters in your message.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          company: company.trim() || undefined,
          phone: phone.trim() || undefined,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Unable to send your message right now.');
        return;
      }
      setSentId(data.id || 'recorded');
    } catch {
      setError('Network error while sending message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto">
          <p className="text-xs font-mono font-medium text-[#F47B20]">Contact TEKORA</p>
          <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white max-w-3xl leading-[1.12]">
            Get in touch with our assessment team.
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A5AE] max-w-2xl">
            Reach out for security assessment inquiries, agency partnerships across Ethiopia, or
            questions about continuous website monitoring.
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-[#FAFAF9]">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          <div className="lg:col-span-7 bg-white border border-[#EAEAEA] rounded-[12px] p-4 sm:p-6 md:p-8">
            {sentId ? (
              <div className="space-y-5">
                <div className="w-11 h-11 rounded-[10px] bg-[#269B69]/12 text-[#269B69] flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h2 className="font-display font-bold text-2xl text-[#202124]">
                  Message Sent to TEKORA
                </h2>
                <p className="text-sm text-[#555555] leading-relaxed">
                  Thank you for contacting TEKORA. Your inquiry has been recorded in our team inbox
                  and an administrator has been notified. We will respond to{' '}
                  <span className="font-mono text-[#202124]">{email}</span>.
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSentId(null);
                      setSubject('');
                      setMessage('');
                    }}
                    className="px-4 py-2 rounded-[10px] border border-[#EAEAEA] text-xs font-medium text-[#202124] cursor-pointer"
                  >
                    Send Another Inquiry
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/request-assessment')}
                    className="px-4 py-2 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold cursor-pointer"
                  >
                    Request Website Assessment
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h2 className="font-display font-bold text-xl text-[#202124]">Send an Inquiry</h2>
                <p className="mt-1 text-sm text-[#777777]">
                  Messages are delivered directly to TEKORA’s operations queue.
                </p>

                {error && (
                  <div className="mt-5 p-3.5 rounded-[10px] bg-[#D94B4B]/8 border border-[#D94B4B]/25 text-xs text-[#D94B4B] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Your Name
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Sara Tadesse"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Business Email
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="sara@organization.et"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Company / Agency (Optional)
                      </label>
                      <input
                        type="text"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="Organization name"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#202124] mb-1.5">
                        Phone Number (Optional)
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+251 9..."
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#202124] mb-1.5">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Website security assessment inquiry"
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#202124] mb-1.5">
                      Message
                    </label>
                    <textarea
                      rows={5}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can TEKORA assist your business or web development team?"
                      className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#EAEAEA] text-sm focus:outline-none focus:border-[#F47B20]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    <span>{submitting ? 'Sending Message...' : 'Send Message'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-[#EAEAEA] rounded-[12px] p-6 space-y-4">
              <h3 className="font-display font-semibold text-base text-[#202124]">
                TEKORA Operations Desk
              </h3>
              <div className="space-y-4 text-sm text-[#555555]">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">Location</p>
                    <p className="text-sm text-[#555555]">Addis Ababa, Ethiopia</p>
                    <p className="text-xs text-[#777777] mt-0.5">
                      Serving Ethiopian businesses, fintechs &amp; web agencies nationwide
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">Phone &amp; Telebirr Desk</p>
                    <a
                      href="tel:+251941583795"
                      className="font-mono text-xs text-[#202124] hover:text-[#DD6412] tabular-nums"
                    >
                      +251 94 158 3795
                    </a>
                    <p className="text-xs text-[#777777] mt-0.5">Local number: 094 158 3795</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">Email</p>
                    <a
                      href="mailto:barkotteketel943@gmail.com"
                      className="font-mono text-xs text-[#202124] hover:text-[#DD6412]"
                    >
                      barkotteketel943@gmail.com
                    </a>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">Support Hours</p>
                    <p className="text-xs text-[#555555]">
                      Monday – Saturday, 08:30 – 18:00 EAT (UTC+3)
                    </p>
                  </div>
                </div>
              </div>
              <div className="pt-3 border-t border-[#EAEAEA] flex flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => navigate('/about')}
                  className="text-xs font-semibold text-[#202124] hover:text-[#DD6412] cursor-pointer"
                >
                  Who’s Behind TEKORA
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/terms')}
                  className="text-xs font-semibold text-[#DD6412] hover:underline cursor-pointer"
                >
                  Terms &amp; Authorization Policy
                </button>
              </div>
            </div>

            <div className="bg-white border border-[#EAEAEA] rounded-[12px] p-6 space-y-3">
              <h3 className="font-display font-semibold text-base text-[#202124]">
                Looking to assess a live website?
              </h3>
              <p className="text-xs text-[#555555] leading-relaxed">
                Use the dedicated Assessment Request form so we can capture your target URL,
                business sector, and domain authorization details securely.
              </p>
              <button
                type="button"
                onClick={() => navigate('/request-assessment')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#111215] hover:bg-[#23252A] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <span>Open Assessment Request Form</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function AboutPage({ navigate }: { navigate: (to: string) => void }) {
  return (
    <div>
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto">
          <p className="text-xs font-mono font-medium text-[#F47B20]">About TEKORA</p>
          <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white max-w-3xl leading-[1.12]">
            Trusted website security assessments and monitoring for Ethiopia’s digital economy.
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A5AE] leading-relaxed max-w-2xl">
            Stay aware. Stay protected. TEKORA helps Ethiopian organizations and web development
            agencies uncover external security risks early—with clear evidence, zero hype, and
            strict authorization governance.
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-white border-b border-[#EAEAEA]">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="p-5 sm:p-6 rounded-[12px] border border-[#EAEAEA] bg-[#FAFAF9]">
            <Building2 className="w-5 h-5 text-[#F47B20]" />
            <h2 className="mt-3 font-display font-semibold text-base text-[#202124]">
              Built for Ethiopian Businesses &amp; Agencies
            </h2>
            <p className="mt-2 text-sm text-[#555555] leading-relaxed">
              From fintech portals and e-commerce storefronts to university and agency client sites,
              TEKORA provides structured external posture visibility tailored to real operational
              teams.
            </p>
          </div>
          <div className="p-5 sm:p-6 rounded-[12px] border border-[#EAEAEA] bg-[#FAFAF9]">
            <FileCheck2 className="w-5 h-5 text-[#F47B20]" />
            <h2 className="mt-3 font-display font-semibold text-base text-[#202124]">
              Authorization-First Assessments
            </h2>
            <p className="mt-2 text-sm text-[#555555] leading-relaxed">
              We never scan websites blindly from a public form. Every assessment request goes
              through review, explicit authorization confirmation, and scope approval before checks
              are executed.
            </p>
          </div>
          <div className="p-5 sm:p-6 rounded-[12px] border border-[#EAEAEA] bg-[#FAFAF9]">
            <Globe className="w-5 h-5 text-[#F47B20]" />
            <h2 className="mt-3 font-display font-semibold text-base text-[#202124]">
              From Point-in-Time Reports to Continuous Monitoring
            </h2>
            <p className="mt-2 text-sm text-[#555555] leading-relaxed">
              Start with an authorized security assessment and downloadable executive PDF report,
              then transition smoothly into ongoing scheduled monitoring as your digital footprint
              grows.
            </p>
          </div>
        </div>
      </section>

      {/* Who's Behind TEKORA */}
      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-[#FAFAF9] border-b border-[#EAEAEA]">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-mono font-medium text-[#DD6412]">Who’s Behind TEKORA</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.02em] text-[#202124]">
              Engineered in Addis Ababa with direct human accountability.
            </h2>
            <p className="text-sm sm:text-base text-[#555555] leading-relaxed">
              TEKORA was founded by <strong className="text-[#202124]">Bereket Teketel</strong>{' '}
              and is operated by our Security Assessment &amp; Web Engineering Desk in Addis Ababa.
              We saw Ethiopian fintechs, e-commerce teams, universities, and web agencies launching
              critical platforms rapidly—often leaving Firestore rules, Supabase policies, TLS
              ciphers, or client-side API keys exposed without clear engineering feedback.
            </p>
            <p className="text-sm text-[#555555] leading-relaxed">
              Rather than running blind automated crawlers or overwhelming teams with noisy logs,
              every assessment on TEKORA is reviewed personally: ownership consent is confirmed,
              external checks and internal rule audits are verified, and findings are delivered in
              plain technical guidance alongside an executive PDF report.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-[12px] bg-white border border-[#EAEAEA] space-y-1.5">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#F47B20]" />
                  <h3 className="font-display font-semibold text-sm text-[#202124]">
                    Human-Verified Reviews
                  </h3>
                </div>
                <p className="text-xs text-[#555555] leading-relaxed">
                  Every CBE/Telebirr payment reference, Deep Audit rule file, and target scope is
                  reviewed directly by TEKORA engineers prior to execution.
                </p>
              </div>
              <div className="p-4 rounded-[12px] bg-white border border-[#EAEAEA] space-y-1.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F47B20]" />
                  <h3 className="font-display font-semibold text-sm text-[#202124]">
                    Transparent Local Governance
                  </h3>
                </div>
                <p className="text-xs text-[#555555] leading-relaxed">
                  Clear ETB pricing, local phone &amp; email support, and documented authorization
                  consent before any website check is run.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#EAEAEA] rounded-[12px] p-6 space-y-5">
            <div className="pb-4 border-b border-[#EAEAEA]">
              <p className="text-xs font-mono font-medium text-[#DD6412]">Leadership &amp; Desk</p>
              <h3 className="mt-1 font-display font-bold text-lg text-[#202124]">
                Bereket Teketel
              </h3>
              <p className="text-xs text-[#555555] mt-0.5">
                Founder &amp; Lead Security Engineer · TEKORA Ethiopia
              </p>
            </div>

            <div className="space-y-3.5 text-sm">
              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#202124]">Direct Phone</p>
                  <a
                    href="tel:+251941583795"
                    className="font-mono text-xs text-[#202124] hover:text-[#DD6412] tabular-nums"
                  >
                    +251 94 158 3795
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#202124]">Security Desk Email</p>
                  <a
                    href="mailto:barkotteketel943@gmail.com"
                    className="font-mono text-xs text-[#202124] hover:text-[#DD6412]"
                  >
                    barkotteketel943@gmail.com
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#202124]">Desk Hours</p>
                  <p className="text-xs text-[#555555]">Mon – Sat, 08:30 – 18:00 EAT (UTC+3)</p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#EAEAEA]">
              <button
                type="button"
                onClick={() => navigate('/terms')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DD6412] hover:underline cursor-pointer"
              >
                <span>Read Terms of Service &amp; Authorization Policy</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-white">
        <div className="max-w-[1200px] mx-auto bg-[#FAFAF9] border border-[#EAEAEA] rounded-[12px] p-5 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#202124]">
              Ready to schedule a website security assessment?
            </h2>
            <p className="mt-1.5 text-sm text-[#555555] max-w-xl">
              Submit your website URL and organization details for authorization review, or contact
              our Ethiopia assessment desk directly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0 w-full md:w-auto">
            <button
              type="button"
              onClick={() => navigate('/request-assessment')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <span>Request Assessment</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="min-h-[44px] px-5 py-2.5 rounded-[10px] border border-[#EAEAEA] hover:border-[#D0D0D0] bg-white text-sm font-medium text-[#202124] whitespace-nowrap cursor-pointer"
            >
              Contact Us
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
