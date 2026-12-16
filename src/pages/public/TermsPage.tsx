import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Lock,
  Mail,
  Phone,
  Scale,
  ShieldCheck,
} from 'lucide-react';

interface TermsPageProps {
  navigate: (to: string) => void;
}

export function TermsPage({ navigate }: TermsPageProps) {
  return (
    <div>
      {/* Dark Grid Hero */}
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto">
          <p className="text-xs font-mono font-medium text-[#F47B20]">
            Terms of Service &amp; Authorization Policy
          </p>
          <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white max-w-3xl leading-[1.12]">
            Clear service terms and strict domain authorization governance.
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A5AE] leading-relaxed max-w-2xl">
            Every security scan and assessment performed by TEKORA follows documented customer
            consent, strictly passive inspection boundaries, and confidential report handling.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-[#FAFAF9]">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Primary Terms & Authorization Sections */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. Authorization Consent Flow */}
            <article
              id="authorization"
              className="bg-white border border-[#EAEAEA] rounded-[12px] p-5 sm:p-8 space-y-5"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[10px] bg-[#FFF4E9] text-[#F47B20] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-mono font-medium text-[#DD6412]">Section 01</p>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#202124]">
                    Authorization &amp; Consent Flow
                  </h2>
                </div>
              </div>

              <p className="text-sm text-[#555555] leading-relaxed">
                TEKORA never executes unrequested scans against third-party websites. Before any
                one-time scan, deep configuration audit, or recurring monitoring profile is
                activated, the requesting customer or authorized web agency must complete our
                three-stage consent workflow:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div className="p-4 rounded-[10px] bg-[#FAFAF9] border border-[#EAEAEA] space-y-1.5">
                  <p className="text-xs font-mono font-semibold text-[#DD6412]">01 · Scope Entry</p>
                  <p className="text-sm font-semibold text-[#202124]">Target Declaration</p>
                  <p className="text-xs text-[#555555] leading-relaxed">
                    Requester identifies the exact domain URL, organization name, and assessment
                    package (External Scan or Full Deep Audit).
                  </p>
                </div>
                <div className="p-4 rounded-[10px] bg-[#FAFAF9] border border-[#EAEAEA] space-y-1.5">
                  <p className="text-xs font-mono font-semibold text-[#DD6412]">
                    02 · Consent Record
                  </p>
                  <p className="text-sm font-semibold text-[#202124]">Written Attestation</p>
                  <p className="text-xs text-[#555555] leading-relaxed">
                    Requester explicitly confirms domain ownership or written client authorization;
                    TEKORA logs account identity, domain, and consent timestamp.
                  </p>
                </div>
                <div className="p-4 rounded-[10px] bg-[#FAFAF9] border border-[#EAEAEA] space-y-1.5">
                  <p className="text-xs font-mono font-semibold text-[#DD6412]">
                    03 · Desk Approval
                  </p>
                  <p className="text-sm font-semibold text-[#202124]">Verification Gate</p>
                  <p className="text-xs text-[#555555] leading-relaxed">
                    A TEKORA engineer reviews ownership, authorization, and payment confirmation
                    before launching passive checks.
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#555555] leading-relaxed">
                TEKORA reserves the right to decline, pause, or cancel any request where domain
                ownership or written owner permission cannot be reasonably verified.
              </p>
            </article>

            {/* 2. Passive Scope & Operational Boundaries */}
            <article className="bg-white border border-[#EAEAEA] rounded-[12px] p-5 sm:p-8 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[10px] bg-[#FFF4E9] text-[#F47B20] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-mono font-medium text-[#DD6412]">Section 02</p>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#202124]">
                    Assessment Scope &amp; Non-Intrusive Boundaries
                  </h2>
                </div>
              </div>

              <p className="text-sm text-[#555555] leading-relaxed">
                All TEKORA automated checks are engineered to remain strictly passive, read-only,
                and safe for live production websites:
              </p>

              <ul className="space-y-2.5 text-sm text-[#555555]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#202124]">External Surface Scan:</strong> Inspects
                    public HTTP response headers, TLS/HTTPS certificates, CORS headers, DNS
                    posture, publicly exposed backup/config paths, and leaked client-side secret
                    patterns.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#202124]">Full Deep Audit:</strong> Combines full
                    External Surface Scan coverage with static inspection of customer-provided
                    Firestore rules, Supabase RLS SQL policies, and{' '}
                    <span className="font-mono text-xs text-[#202124]">package.json</span>{' '}
                    manifests for known dependency advisories.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F47B20] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#202124]">Zero Exploitation Policy:</strong> TEKORA
                    never performs credential brute-forcing, denial-of-service traffic generation,
                    destructive payloads, or unauthorized modification of live customer data.
                  </span>
                </li>
              </ul>
            </article>

            {/* 3. Data Confidentiality & Customer Files */}
            <article className="bg-white border border-[#EAEAEA] rounded-[12px] p-5 sm:p-8 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[10px] bg-[#FFF4E9] text-[#F47B20] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-mono font-medium text-[#DD6412]">Section 03</p>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#202124]">
                    Confidentiality &amp; Report Handling
                  </h2>
                </div>
              </div>

              <p className="text-sm text-[#555555] leading-relaxed">
                Target hostnames, submitted security rules, dependency files, and resulting
                vulnerability findings are treated as strictly confidential customer records. Reports
                and PDF exports are restricted to the authenticated customer workspace and assigned
                TEKORA reviewers, and are never sold, indexed publicly, or disclosed to outside
                parties unless required by law or explicitly requested in writing by the customer.
              </p>
            </article>

            {/* 4. Fees, Payment Verification & Limitations */}
            <article className="bg-white border border-[#EAEAEA] rounded-[12px] p-5 sm:p-8 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[10px] bg-[#FFF4E9] text-[#F47B20] flex items-center justify-center shrink-0">
                  <Scale className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-mono font-medium text-[#DD6412]">Section 04</p>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#202124]">
                    One-Time Fees, Payment Verification &amp; Disclaimers
                  </h2>
                </div>
              </div>

              <ul className="space-y-2.5 text-sm text-[#555555] leading-relaxed">
                <li>
                  • <strong className="text-[#202124]">One-Time Assessments:</strong> Standard
                  pricing is stated clearly in Ethiopian Birr (ETB) before order confirmation
                  (4,500 ETB for External Surface Scan; 6,500 ETB for Full Deep Audit, unless
                  explicitly waived by a TEKORA promotional approval).
                </li>
                <li>
                  • <strong className="text-[#202124]">Manual Payment Confirmation:</strong>{' '}
                  Payments via Commercial Bank of Ethiopia (CBE) or Telebirr are verified by
                  TEKORA administrators using your submitted transaction reference before execution
                  begins.
                </li>
                <li>
                  • <strong className="text-[#202124]">Point-in-Time Findings:</strong> Passive
                  external posture scans and static configuration reviews reflect observable risk at
                  the time of testing. Absence of findings does not guarantee immunity from future
                  code regressions, zero-day vulnerabilities, or insider threats, and does not
                  substitute for full manual penetration testing.
                </li>
              </ul>
            </article>
          </div>

          {/* Governance Contact & Actions Sidebar */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-[#EAEAEA] rounded-[12px] p-6 space-y-4">
              <h3 className="font-display font-semibold text-base text-[#202124]">
                Governance &amp; Authorization Desk
              </h3>
              <p className="text-xs text-[#555555] leading-relaxed">
                Questions about authorization scope, agency client approvals, or data handling?
                Reach TEKORA directly.
              </p>
              <div className="space-y-3 text-sm text-[#555555] pt-1">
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
              </div>
            </div>

            <div className="bg-[#141519] text-white border border-white/10 rounded-[12px] p-6 space-y-4">
              <h3 className="font-display font-semibold text-base text-white">
                Ready to start an authorized assessment?
              </h3>
              <p className="text-xs text-[#A1A5AE] leading-relaxed">
                Proceed to our guided one-time scan order workflow or submit a custom organization
                assessment request.
              </p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/security-scan')}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <span>Order One-Time Scan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/request-assessment')}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] border border-white/15 hover:border-white/30 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <span>Request Custom Assessment</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
