import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
} from 'lucide-react';
import {
  BillingCycle,
  ONE_TIME_DEEP_AUDIT_PRICE_ETB,
  ONE_TIME_SCAN_PRICE_ETB,
  OneTimeScanTier,
  PlanConfig,
} from '../../shared/types.ts';
import { PricingTierGrid } from '../../components/PricingTierGrid.tsx';
import { TekoraSecurityOrbit } from '../../components/TekoraSecurityOrbit.tsx';
import { HowItHelpsModal } from '../../components/HowItHelpsModal.tsx';

interface HomePageProps {
  plans: PlanConfig[];
  navigate: (to: string) => void;
}

const PREVIEW_SITES = [
  {
    name: 'Northstar Logistics',
    url: 'https://northstar-freight.example',
    client: 'Northstar Group',
    posture: 'Healthy',
    tlsDays: 74,
    headers: '6 / 6',
    findings: 0,
  },
  {
    name: 'Kestrel Architecture',
    url: 'https://kestrelstudio.example',
    client: 'Kestrel LLP',
    posture: 'Warning',
    tlsDays: 21,
    headers: '4 / 6',
    findings: 2,
  },
  {
    name: 'Brampton Dental Care',
    url: 'https://bramptondental.example',
    client: 'Brampton Health',
    posture: 'Critical',
    tlsDays: 9,
    headers: '3 / 6',
    findings: 3,
  },
];

const FAQS = [
  {
    q: 'What does TEKORA check during a website assessment?',
    a: 'TEKORA runs passive, non-intrusive external checks covering HTTPS availability, TLS certificate trust and expiration, HTTP security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy), DNS records (SPF, DMARC, CAA), public exposures (.env, .git, directory listings, source maps), and cookie security flags.',
  },
  {
    q: 'Is domain authorization required before an assessment?',
    a: 'Yes. Every website submitted to TEKORA requires confirmation that your organization owns the domain or holds written authorization before any inspection begins.',
  },
  {
    q: 'Does TEKORA replace a full manual penetration test?',
    a: 'No. Passive external assessments and continuous monitoring catch exposed files, expiring certificates, and misconfigured security headers early, but they do not replace source-code audits or full manual penetration testing.',
  },
  {
    q: 'What is included in the client PDF security report?',
    a: 'Every completed assessment includes an executive summary, availability and TLS posture, categorized check outcomes, numbered technical findings with plain-English impact and remediation steps, and a prioritized action plan.',
  },
];

export function HomePage({ plans, navigate }: HomePageProps) {
  const [previewTab, setPreviewTab] = useState<'portfolio' | 'checks' | 'finding'>('portfolio');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [oneTimeTier, setOneTimeTier] = useState<OneTimeScanTier>('external');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showHowItHelps, setShowHowItHelps] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  return (
    <div>
      {/* 1. Minimal Obsidian & Warm Orange Hero */}
      <section className="bg-tekora-hero-glow relative lg:min-h-[100dvh] flex items-center pt-20 pb-10 sm:pt-24 sm:pb-12 md:pt-28 md:pb-20 px-4 sm:px-6 md:px-12 xl:px-16 overflow-hidden">
        <div className="w-full max-w-[1680px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-8 xl:gap-12 items-center">
            {/* Left Edge Narrative Column */}
            <div className="lg:col-span-5 text-left">
              <h1 className="font-hero font-bold tracking-[-0.02em] text-white text-balance text-[clamp(2rem,4.9vw,4.75rem)] leading-[1.05] sm:leading-[1.03]">
                Stay aware.
                <br />
                Stay protected.
              </h1>

              <p className="mt-4 sm:mt-6 text-sm sm:text-base md:text-lg text-[#D4D7DF] leading-relaxed max-w-lg">
                Authorized external security assessments and continuous monitoring for Ethiopian
                businesses and web development agencies.
              </p>

              <div className="mt-6 sm:mt-9 flex flex-wrap items-center gap-3 sm:gap-5">
                <button
                  type="button"
                  onClick={() => navigate('/request-assessment')}
                  className="group btn-tekora inline-flex items-center justify-center gap-2 min-h-[44px] px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer whitespace-nowrap shadow-[0_12px_32px_rgba(244,123,32,0.25)]"
                >
                  <span>Request Assessment</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowHowItHelps(true)}
                  className="btn-tekora-light inline-flex items-center justify-center min-h-[44px] px-4 sm:px-5 py-2.5 sm:py-3.5 rounded-[10px] bg-white hover:bg-[#FFF8F2] text-[#DD6412] hover:text-[#C55307] border border-white/85 text-sm font-semibold cursor-pointer whitespace-nowrap shadow-[0_10px_26px_rgba(0,0,0,0.26)]"
                >
                  How It Helps
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/services')}
                  className="min-h-[36px] text-sm font-semibold text-white border-b border-white/30 hover:border-[#F47B20] hover:text-[#FFA756] pb-0.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Explore Services
                </button>
              </div>
            </div>

            {/* Oversized Orbital Showcase */}
            <div className="lg:col-span-7 flex items-center justify-center lg:justify-end">
              <TekoraSecurityOrbit onExploreServices={() => navigate('/services')} />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Calm Interactive Workspace Preview (Isolated on Obsidian Canvas Below the Fold) */}
      <section className="py-10 sm:py-12 md:py-20 px-4 sm:px-6 md:px-12 xl:px-16 bg-[#111215] text-white border-t border-white/8">
        <div className="w-full max-w-[1680px] mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-8 md:mb-12">
            <div>
              <p className="text-xs font-mono font-medium text-[#F47B20]">Platform Preview</p>
              <h2 className="mt-2 sm:mt-3 font-display font-bold text-xl sm:text-2xl md:text-3xl tracking-[-0.02em] text-white text-balance">
                Every website, check outcome, and finding in one place.
              </h2>
            </div>

            <div className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-[#1D2027] border border-white/10 rounded-[10px] self-start">
              <button
                type="button"
                onClick={() => setPreviewTab('portfolio')}
                className={`px-3 sm:px-3.5 py-1.5 min-h-[36px] text-xs font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                  previewTab === 'portfolio'
                    ? 'bg-[#F47B20] text-white'
                    : 'text-[#A1A5AE] hover:text-white'
                }`}
              >
                Portfolio Overview
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('checks')}
                className={`px-3 sm:px-3.5 py-1.5 min-h-[36px] text-xs font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                  previewTab === 'checks'
                    ? 'bg-[#F47B20] text-white'
                    : 'text-[#A1A5AE] hover:text-white'
                }`}
              >
                Check Categories
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('finding')}
                className={`px-3 sm:px-3.5 py-1.5 min-h-[36px] text-xs font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                  previewTab === 'finding'
                    ? 'bg-[#F47B20] text-white'
                    : 'text-[#A1A5AE] hover:text-white'
                }`}
              >
                Finding Anatomy
              </button>
            </div>
          </div>

          <div className="bg-[#17191E] border border-white/10 rounded-[14px] overflow-hidden">
            {previewTab === 'portfolio' && (
              <div className="p-4 sm:p-6 md:p-10 bg-white text-[#202124]">
                <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#EAEAEA] rounded-[12px] overflow-hidden">
                  <div className="p-3.5 sm:p-5 border-b border-r lg:border-b-0 border-[#EAEAEA]">
                    <p className="text-[11px] sm:text-xs text-[#777777]">Websites monitored</p>
                    <p className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-display font-bold text-[#202124] tabular-nums">
                      3
                    </p>
                  </div>
                  <div className="p-3.5 sm:p-5 border-b lg:border-b-0 lg:border-r border-[#EAEAEA]">
                    <p className="text-[11px] sm:text-xs text-[#777777]">Critical findings</p>
                    <p className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-display font-bold text-[#D94B4B] tabular-nums">
                      1
                    </p>
                  </div>
                  <div className="p-3.5 sm:p-5 border-r border-[#EAEAEA]">
                    <p className="text-[11px] sm:text-xs text-[#777777]">Warnings</p>
                    <p className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-display font-bold text-[#C6831E] tabular-nums">
                      4
                    </p>
                  </div>
                  <div className="p-3.5 sm:p-5">
                    <p className="text-[11px] sm:text-xs text-[#777777]">Healthy websites</p>
                    <p className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-display font-bold text-[#269B69] tabular-nums">
                      1
                    </p>
                  </div>
                </div>

                {/* Mobile compact cards */}
                <div className="mt-4 md:hidden divide-y divide-[#EAEAEA] border border-[#EAEAEA] rounded-[12px] overflow-hidden">
                  {PREVIEW_SITES.map((s) => (
                    <div key={s.name} className="p-3.5 bg-white space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-sm text-[#202124] truncate">{s.name}</div>
                          <div className="text-[11px] font-mono text-[#777777] truncate">{s.url}</div>
                        </div>
                        <div className="shrink-0">
                          {s.posture === 'Healthy' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#269B69]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Healthy
                            </span>
                          )}
                          {s.posture === 'Warning' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#C6831E]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Warning
                            </span>
                          )}
                          {s.posture === 'Critical' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D94B4B]">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Critical
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#555555] font-mono tabular-nums">
                        <span>TLS: {s.tlsDays}d left</span>
                        <span>Headers: {s.headers}</span>
                        <span>Open: {s.findings}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 hidden md:block overflow-x-auto border border-[#EAEAEA] rounded-[12px]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EAEAEA] bg-[#FAFAF9] text-xs font-medium text-[#777777]">
                        <th className="py-3.5 px-4">Website</th>
                        <th className="py-3.5 px-4">Client</th>
                        <th className="py-3.5 px-4">Posture</th>
                        <th className="py-3.5 px-4 text-right">TLS Expiry</th>
                        <th className="py-3.5 px-4 text-right">Headers</th>
                        <th className="py-3.5 px-4 text-right">Open Issues</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F1EF] text-sm">
                      {PREVIEW_SITES.map((s) => (
                        <tr key={s.name} className="hover:bg-[#FAFAF9]">
                          <td className="py-4 px-4">
                            <div className="font-medium text-[#202124]">{s.name}</div>
                            <div className="text-xs font-mono text-[#777777]">{s.url}</div>
                          </td>
                          <td className="py-4 px-4 text-[#555555]">{s.client}</td>
                          <td className="py-4 px-4">
                            {s.posture === 'Healthy' && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#269B69]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Healthy
                              </span>
                            )}
                            {s.posture === 'Warning' && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C6831E]">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Warning
                              </span>
                            )}
                            {s.posture === 'Critical' && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D94B4B]">
                                <AlertCircle className="w-3.5 h-3.5" />
                                Critical
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-4 text-right tabular-nums font-mono text-xs text-[#202124]">
                            {s.tlsDays}d left
                          </td>
                          <td className="py-4 px-4 text-right tabular-nums font-mono text-xs text-[#202124]">
                            {s.headers}
                          </td>
                          <td className="py-4 px-4 text-right tabular-nums font-medium text-[#202124]">
                            {s.findings}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {previewTab === 'checks' && (
              <div className="p-4 sm:p-6 md:p-10 bg-[#17191E] grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6 md:gap-8">
                {[
                  {
                    title: 'HTTPS & TLS Lifecycle',
                    desc: 'Verifies certificate trust chains, TLS protocol versions, HTTP-to-HTTPS redirects, and upcoming expiration dates.',
                  },
                  {
                    title: 'HTTP Security Headers',
                    desc: 'Audits Strict-Transport-Security, Content-Security-Policy, X-Frame-Options, nosniff, and Referrer-Policy.',
                  },
                  {
                    title: 'DNS Security Records',
                    desc: 'Checks domain SPF, DMARC, and CAA records to reduce email spoofing and unauthorized certificate issuance.',
                  },
                  {
                    title: 'Public Resource Exposure',
                    desc: 'Safely inspects for accidentally exposed .env files, .git metadata, directory listings, and JS source maps.',
                  },
                  {
                    title: 'Cookie Security Flags',
                    desc: 'Confirms whether response cookies enforce Secure, HttpOnly, and SameSite attributes.',
                  },
                  {
                    title: 'Configuration Drift Tracking',
                    desc: 'Compares consecutive assessments to highlight header removals, renewals, or newly exposed files.',
                  },
                ].map((item) => (
                  <div key={item.title} className="border-t border-white/10 pt-3.5 sm:pt-5">
                    <h4 className="font-display font-semibold text-sm text-white">{item.title}</h4>
                    <p className="mt-1.5 sm:mt-2 text-xs text-[#A1A5AE] leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            )}

            {previewTab === 'finding' && (
              <div className="p-4 sm:p-6 md:p-10 bg-white text-[#202124] grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-10">
                <div className="space-y-3 sm:space-y-4">
                  <div className="text-xs font-medium text-[#D94B4B] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>High Severity · TLS Lifecycle</span>
                  </div>
                  <h4 className="font-display text-base sm:text-lg font-bold text-[#202124]">
                    TLS certificate expires in 9 days
                  </h4>
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">1. What was detected</p>
                    <p className="mt-1 text-sm text-[#555555]">
                      The active TLS certificate on brampton-example will expire in 9 days.
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">2. Why it matters</p>
                    <p className="mt-1 text-sm text-[#555555]">
                      If automated renewal fails, visitors immediately receive browser security
                      warnings blocking access to your client’s site.
                    </p>
                  </div>
                </div>
                <div className="space-y-3 sm:space-y-4 min-w-0">
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">3. Observed Evidence</p>
                    <pre className="mt-1.5 p-3 sm:p-3.5 rounded-[10px] bg-[#141519] text-xs font-mono text-[#E5E7EB] overflow-x-auto whitespace-pre-wrap break-words">
                      Certificate Valid To: Dec 17, 2026 (9 days remaining)
                    </pre>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">4. Recommended next step</p>
                    <p className="mt-1 text-sm text-[#555555]">
                      Verify ACME renewal or hosting TLS configuration, renew the certificate, and
                      confirm resolution via recheck.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. One-Time Scan Highlight (Orange & Black Rectangle) + Dark Obsidian Monitoring Plans */}
      <section className="py-10 sm:py-14 md:py-22 px-4 sm:px-6 md:px-12 xl:px-16 bg-[#0B0C0F] bg-[radial-gradient(ellipse_55%_42%_at_50%_0%,rgba(244,123,32,0.16)_0%,transparent_72%)] text-white border-t border-white/8">
        <div className="w-full max-w-[1680px] mx-auto">
          {/* Rectangular Animated Orange & Black One-Time Security Scan & Report */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="relative mb-10 md:mb-14 rounded-[14px] border border-[#F47B20]/60 bg-[#0D0E12] overflow-hidden shadow-[0_24px_75px_rgba(244,123,32,0.16)]"
          >
            {/* Subtle Ambient Orange Top/Right Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_85%_at_86%_22%,rgba(244,123,32,0.28)_0%,rgba(221,100,18,0.08)_50%,transparent_78%)]"
            />

            {/* Animated Orange Scanner Sweep Line Across Top Edge */}
            {!shouldReduceMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ x: '-45%' }}
                animate={{ x: '165%' }}
                transition={{
                  duration: 4.2,
                  repeat: Infinity,
                  repeatDelay: 1.8,
                  ease: 'easeInOut',
                }}
                className="pointer-events-none absolute top-0 left-0 h-[2px] w-1/3 bg-gradient-to-r from-transparent via-[#FFA756] to-transparent"
              />
            )}

            {/* Animated Sweeping Highlight Beam Across Rectangular Surface */}
            {!shouldReduceMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ x: '-110%', opacity: 0 }}
                animate={{ x: '190%', opacity: [0, 0.35, 0] }}
                transition={{
                  duration: 5.5,
                  repeat: Infinity,
                  repeatDelay: 2.5,
                  ease: 'easeInOut',
                }}
                className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#F47B20]/10 to-transparent skew-x-[-18deg]"
              />
            )}

            <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 p-5 sm:p-7 md:p-10 items-stretch">
              {/* Left Text & Included Checks */}
              <div className="lg:col-span-7 flex flex-col justify-between">
                <div>
                  <p className="text-[11px] sm:text-xs font-mono font-semibold tracking-[0.06em] text-[#F47B20]">
                    ONE-TIME SECURITY ASSESSMENT
                  </p>
                  <h2 className="mt-2 font-display font-bold text-xl sm:text-2xl md:text-4xl tracking-[-0.02em] text-white text-balance leading-[1.15] sm:leading-[1.1]">
                    Find Security Weaknesses Before Attackers Do.
                  </h2>
                  <p className="mt-2.5 sm:mt-3.5 text-sm md:text-base text-[#D1D5DB] leading-relaxed max-w-2xl">
                    {oneTimeTier === 'deep_audit'
                      ? 'Combine live external surface scanning with internal Firestore/Supabase security rules and package vulnerability auditing—built to catch privilege-escalation and data-exposure bugs before attackers exploit them.'
                      : 'Get your website professionally assessed by TEKORA. Identify external security weaknesses, exposed backups or secrets, and receive a detailed PDF report explaining what needs attention.'}
                  </p>
                </div>

                <ul className="mt-5 sm:mt-7 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs md:text-[13px] text-[#E5E7EB]">
                  {(oneTimeTier === 'deep_audit'
                    ? [
                        'Full External Surface Scan (TLS, headers, CORS, DNS, exposed backups & secrets).',
                        'Firestore Security Rules & privilege-escalation audit.',
                        'Supabase & PostgreSQL RLS policy inspection.',
                        'package.json dependency CVE & advisory matching.',
                        'Unrestricted write / free-upgrade & pricing bypass checks.',
                        'Risk classification & prioritized technical evidence.',
                        'Combined executive & developer PDF security report.',
                        'Clear step-by-step code & rule fixes.',
                      ]
                    : [
                        'SSL/TLS security analysis.',
                        'HTTP security-header & CORS assessment.',
                        'DNS security checks (SPF, DMARC, CAA).',
                        'Cookie security analysis.',
                        'Exposed backup, .env & secret scan.',
                        'Technology and version detection.',
                        'Risk classification & technical evidence.',
                        'Professional downloadable PDF security report.',
                      ]
                  ).map((benefit, idx) => (
                    <motion.li
                      key={benefit}
                      initial={shouldReduceMotion ? false : { opacity: 0, x: -8 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.35, delay: Math.min(idx * 0.03, 0.3) }}
                      className="flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#F47B20] shrink-0 mt-0.5" />
                      <span className="leading-snug">{benefit}</span>
                    </motion.li>
                  ))}
                </ul>
              </div>

              {/* Right Orange & Black Rectangular Price & CTA Box */}
              <div className="lg:col-span-5 flex">
                <div className="w-full rounded-[12px] border border-[#F47B20]/45 bg-[#121419]/95 p-5 sm:p-6 md:p-8 flex flex-col justify-between gap-5 sm:gap-6">
                  <div>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B0C0F] border border-white/10 rounded-[10px]">
                      <button
                        type="button"
                        onClick={() => setOneTimeTier('external')}
                        className={`px-3 py-2 min-h-[38px] text-xs font-semibold rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                          oneTimeTier === 'external'
                            ? 'bg-[#F47B20] text-white'
                            : 'text-[#A1A5AE] hover:text-white'
                        }`}
                      >
                        External Scan
                      </button>
                      <button
                        type="button"
                        onClick={() => setOneTimeTier('deep_audit')}
                        className={`px-3 py-2 min-h-[38px] text-xs font-semibold rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                          oneTimeTier === 'deep_audit'
                            ? 'bg-[#F47B20] text-white'
                            : 'text-[#A1A5AE] hover:text-white'
                        }`}
                      >
                        Full Deep Audit
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-white/10">
                      <span className="text-xs font-semibold text-white">
                        {oneTimeTier === 'deep_audit'
                          ? 'External + Database Rules & CVEs'
                          : 'External Surface Security Scan'}
                      </span>
                      <span className="text-[11px] font-mono text-[#FFA756] whitespace-nowrap">
                        Per Website
                      </span>
                    </div>

                    <div className="mt-4 sm:mt-5 flex items-baseline gap-2.5 sm:gap-3 flex-wrap">
                      <span className="font-pixel text-[36px] sm:text-[44px] md:text-[52px] leading-none tracking-[0.02em] text-white tabular-nums">
                        {(oneTimeTier === 'deep_audit'
                          ? ONE_TIME_DEEP_AUDIT_PRICE_ETB
                          : ONE_TIME_SCAN_PRICE_ETB
                        ).toLocaleString()}
                      </span>
                      <span className="text-sm font-semibold text-[#F47B20] whitespace-nowrap">
                        ETB
                      </span>
                    </div>
                    <p className="mt-2 sm:mt-2.5 text-sm text-[#D1D5DB]">
                      {oneTimeTier === 'deep_audit'
                        ? 'URL scan + Firestore/Supabase rules & dependency CVE audit. One-time fee.'
                        : 'URL-only external passive assessment. One-time payment, no subscription.'}
                    </p>
                  </div>

                  <div className="space-y-3 sm:space-y-4">
                    <motion.button
                      type="button"
                      whileHover={shouldReduceMotion ? undefined : { scale: 1.015 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                      onClick={() => navigate(`/security-scan?tier=${oneTimeTier}`)}
                      className="group btn-tekora w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 sm:px-6 sm:py-3.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer whitespace-nowrap shadow-[0_12px_32px_rgba(244,123,32,0.3)]"
                    >
                      <span>
                        {oneTimeTier === 'deep_audit'
                          ? 'Order Full Deep Audit'
                          : 'Get Your Website Scanned'}
                      </span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </motion.button>

                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => navigate('/security-scan#how-it-works')}
                        className="text-xs font-semibold text-[#D1D5DB] hover:text-[#FFA756] border-b border-white/25 hover:border-[#F47B20] pb-0.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Learn How It Works
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-8 md:mb-12">
            <div>
              <p className="text-xs font-mono font-medium text-[#F47B20]">Monitoring Plans</p>
              <h2 className="mt-1.5 sm:mt-2 font-display font-bold text-xl sm:text-2xl md:text-3xl tracking-[-0.02em] text-white">
                Plans scaled cleanly to your portfolio
              </h2>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-[#14161B] border border-white/10 rounded-[10px] self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 min-h-[36px] text-xs font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                  billingCycle === 'monthly'
                    ? 'bg-[#F47B20] text-white'
                    : 'text-[#A1A5AE] hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3.5 py-1.5 min-h-[36px] text-xs font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap ${
                  billingCycle === 'annual'
                    ? 'bg-[#F47B20] text-white'
                    : 'text-[#A1A5AE] hover:text-white'
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <PricingTierGrid plans={plans} billingCycle={billingCycle} navigate={navigate} />

          <div className="mt-6 md:mt-8 text-left md:text-right">
            <button
              type="button"
              onClick={() => navigate('/pricing')}
              className="text-sm font-medium text-[#F47B20] hover:text-[#FFA756] hover:underline cursor-pointer"
            >
              Compare full plan limits and features →
            </button>
          </div>
        </div>
      </section>

      {/* 5. Wide 2-Column FAQ & Final Conversion Band */}
      <section className="py-10 sm:py-12 md:py-20 px-4 sm:px-6 md:px-12 xl:px-16 bg-white">
        <div className="w-full max-w-[1680px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-mono font-medium text-[#DD6412]">Common Questions</p>
            <h2 className="mt-1.5 sm:mt-2 font-display font-bold text-xl sm:text-2xl md:text-3xl tracking-[-0.02em] text-[#202124] text-balance">
              Frequently asked questions
            </h2>
            <p className="mt-2.5 sm:mt-3 text-sm text-[#555555] leading-relaxed max-w-sm">
              Learn how authorized passive assessments work and what gets delivered to your team.
            </p>
            <div className="mt-4 sm:mt-5 flex flex-col items-start gap-2.5">
              <button
                type="button"
                onClick={() => setShowHowItHelps(true)}
                className="text-sm font-semibold text-[#202124] hover:text-[#DD6412] underline underline-offset-4 cursor-pointer"
              >
                See how TEKORA helps (simple guide) →
              </button>
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="text-sm font-semibold text-[#DD6412] hover:underline cursor-pointer"
              >
                Contact TEKORA Team →
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 divide-y divide-[#EAEAEA] border-y border-[#EAEAEA]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-4 sm:py-6">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full min-h-[40px] flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="font-display font-semibold text-sm md:text-base text-[#202124]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#777777] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 sm:mt-3 text-sm text-[#555555] leading-relaxed max-w-3xl">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 md:px-12 xl:px-16 pb-10 sm:pb-12 md:pb-16 pt-2 md:pt-4 bg-white">
        <div className="w-full max-w-[1680px] mx-auto bg-tekora-cta-glow border border-white/10 rounded-[14px] px-5 py-8 sm:px-8 sm:py-12 md:px-14 md:py-16 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 md:gap-8">
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl md:text-3xl tracking-[-0.02em] text-white text-balance">
              Know your external security posture before issues impact clients.
            </h2>
            <p className="mt-2.5 sm:mt-3 text-sm text-[#D1D5DB] max-w-xl leading-relaxed">
              Submit an authorized website security assessment request for your business, or sign up
              to monitor multiple agency sites continuously.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0 w-full md:w-auto">
            <button
              type="button"
              onClick={() => navigate('/request-assessment')}
              className="group btn-tekora inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 sm:px-6 sm:py-3.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>Request Assessment</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="min-h-[44px] px-2 text-sm font-semibold text-[#D1D5DB] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Agency Trial →
            </button>
          </div>
        </div>
      </section>
      <HowItHelpsModal
        open={showHowItHelps}
        onClose={() => setShowHowItHelps(false)}
        onRequestAssessment={() => navigate('/request-assessment')}
      />
    </div>
  );
}
