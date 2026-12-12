import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  FileText,
  Globe,
  Lock,
  RefreshCw,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { BillingCycle, PlanConfig } from '../../shared/types.ts';
import { PricingTierGrid } from '../../components/PricingTierGrid.tsx';

export function ProductPage({ navigate }: { navigate: (to: string) => void }) {
  const capabilities = [
    {
      title: 'Multi-Website Monitoring',
      desc: 'Centralize every client website in a single agency portfolio with client grouping, frequency schedules, and posture filters.',
    },
    {
      title: 'Continuous Security Checks',
      desc: 'Automated hourly, 6-hour, daily, or weekly passive monitoring checks plus on-demand manual scans after deployments.',
    },
    {
      title: 'SSL/TLS Monitoring',
      desc: 'Verify certificate trust chains, issuer metadata, modern TLS protocol negotiation, HTTP-to-HTTPS enforcement, and expiration countdowns.',
    },
    {
      title: 'Security Header Analysis',
      desc: 'Inspect Strict-Transport-Security, Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy on live responses.',
    },
    {
      title: 'DNS Security Checks',
      desc: 'Examine published SPF, DMARC, and CAA records to catch missing email authentication or unrestricted certificate issuance.',
    },
    {
      title: 'Public Exposure Checks',
      desc: 'Safely verify that sensitive configuration files (.env, .git/HEAD), open directory listings, and JS source maps are not exposed.',
    },
    {
      title: 'Finding History & Rechecks',
      desc: 'Track when an issue was first observed, reviewed by a teammate, and confirmed resolved through an automated recheck.',
    },
    {
      title: 'Alerts & Client Reports',
      desc: 'Receive actionable notifications for critical risks or TLS expirations and export clean PDF security posture reports.',
    },
  ];

  return (
    <div>
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto">
          <p className="text-xs font-mono font-medium text-[#F47B20]">TEKORA Platform</p>
          <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white text-balance max-w-3xl leading-[1.12]">
            Continuous external security visibility for every client domain.
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A5AE] leading-relaxed max-w-2xl">
            TEKORA observes the public-facing security posture of your agency’s websites and
            translates technical signals into plain-English actions.
          </p>
        </div>
      </section>

      <section className="py-8 sm:py-12 px-4 sm:px-6 bg-[#FAFAF9] border-b border-[#EAEAEA]">
        <div className="max-w-[1200px] mx-auto">
          <div className="mb-5 sm:mb-8">
            <p className="text-xs font-mono font-medium text-[#DD6412]">Assessment Workflow</p>
            <h2 className="mt-1.5 font-display font-bold text-lg sm:text-xl md:text-2xl text-[#202124]">
              Four clear steps from domain authorization to PDF report
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-y border-[#EAEAEA] divide-y sm:divide-y-0 lg:divide-x divide-[#EAEAEA]">
            {[
              {
                num: '01.',
                title: 'Authorize Scope',
                desc: 'Confirm domain ownership or written client authorization before any external inspection begins.',
              },
              {
                num: '02.',
                title: 'Inspect Passively',
                desc: 'Audit TLS chains, HTTP headers, DNS email records, cookie attributes, and accidental file exposures.',
              },
              {
                num: '03.',
                title: 'Track Drift',
                desc: 'Compare snapshots across deployments to catch dropped security headers or expiring certificates.',
              },
              {
                num: '04.',
                title: 'Deliver PDF Reports',
                desc: 'Provide leadership summaries alongside concrete developer fixes and prioritized action tables.',
              },
            ].map((step) => (
              <div key={step.num} className="py-4 sm:py-6 sm:px-5 lg:px-6 lg:first:pl-0 lg:last:pr-0">
                <p className="text-xs font-mono font-semibold text-[#F47B20]">{step.num}</p>
                <h3 className="mt-1.5 sm:mt-2 font-display font-semibold text-base text-[#202124]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm text-[#555555] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-white border-b border-[#EAEAEA]">
        <div className="max-w-[1200px] mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#EAEAEA] rounded-[12px] overflow-hidden">
            {capabilities.map((cap, idx) => (
              <div
                key={cap.title}
                className={`p-4 sm:p-6 bg-white border-[#EAEAEA] ${
                  idx % 2 === 0 ? 'sm:border-r lg:border-r-0' : ''
                } ${idx % 4 !== 3 ? 'lg:border-r' : ''} ${
                  idx < 4 ? 'lg:border-b' : 'lg:border-b-0'
                } ${idx < capabilities.length - 1 ? 'border-b' : 'border-b-0'} ${
                  idx >= capabilities.length - 2 ? 'sm:border-b-0' : ''
                }`}
              >
                <p className="text-xs font-mono text-[#F47B20]">0{idx + 1}</p>
                <h2 className="mt-1.5 sm:mt-2 font-display font-semibold text-base text-[#202124]">
                  {cap.title}
                </h2>
                <p className="mt-1.5 sm:mt-2 text-sm text-[#555555] leading-relaxed">{cap.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-tekora-grid-light">
        <div className="max-w-[1200px] mx-auto bg-white border border-[#EAEAEA] rounded-[14px] p-5 sm:p-8 md:p-10">
          <h2 className="font-display font-bold text-xl sm:text-2xl text-[#202124]">
            What TEKORA detects—and what it does not
          </h2>
          <p className="mt-2 text-sm text-[#555555] max-w-2xl">
            Honest visibility matters. TEKORA never claims a website is completely secure simply
            because passive checks pass.
          </p>

          <div className="mt-6 sm:mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-8">
            <div className="p-4 sm:p-6 rounded-[12px] bg-[#FAFAF9] border border-[#EAEAEA]">
              <h3 className="font-display font-semibold text-base text-[#269B69] mb-4">
                What TEKORA detects passively
              </h3>
              <ul className="space-y-3 text-sm text-[#202124]">
                {[
                  'Expired, untrusted, or soon-to-expire TLS certificates',
                  'Missing HTTP security headers and weak CSP directives',
                  'Missing SPF, DMARC, or CAA DNS records',
                  'Exposed .env files, .git metadata, directory listings, and JS source maps',
                  'Cookies missing Secure, HttpOnly, or SameSite attributes',
                  'Observable header, DNS, or TLS changes between scans',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#269B69] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 sm:p-6 rounded-[12px] bg-[#FAFAF9] border border-[#EAEAEA]">
              <h3 className="font-display font-semibold text-base text-[#555555] mb-4">
                Outside passive monitoring scope
              </h3>
              <ul className="space-y-3 text-sm text-[#555555]">
                {[
                  'Authenticated business-logic flaws or backend code vulnerabilities',
                  'Intrusive exploit payloads, brute-force attacks, or load testing',
                  'Server OS patch levels or internal database configuration',
                  'Third-party WordPress/CMS plugin vulnerabilities behind authentication',
                  'Formal compliance certification or manual penetration testing',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <X className="w-4 h-4 text-[#777777] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-[#EAEAEA] flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-[#777777]">
              All checks validate target DNS and block private/internal IP ranges to safeguard
              infrastructure.
            </p>
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => navigate('/request-assessment')}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
              >
                <span>Request Assessment</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-[10px] border border-[#EAEAEA] hover:border-[#D0D0D0] text-[#202124] text-sm font-medium cursor-pointer"
              >
                <span>Agency Trial</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function FeaturesPage({ navigate }: { navigate: (to: string) => void }) {
  const sections = [
    {
      icon: Globe,
      title: 'Portfolio Monitoring',
      summary: 'Manage dozens of client sites without spreadsheet tracking.',
      points: [
        'Group websites by client name and filter by Healthy, Needs Attention, or Critical posture.',
        'Search across domain URLs and inspect next scheduled scan timestamps at a glance.',
      ],
      sample: 'portfolio.filter(posture="Critical") -> 1 site requiring attention',
    },
    {
      icon: Lock,
      title: 'Website Security Checks',
      summary: 'Six structured passive assessment categories per domain.',
      points: [
        'HTTPS & TLS, HTTP security headers, DNS configuration, public exposure probes, cookie attributes, and configuration drift.',
        'Strict SSRF-safe validation blocks internal/loopback resolution and enforces timeouts.',
      ],
      sample: 'tls.verify(host) -> TLSv1.3 · Issuer: Let’s Encrypt · 74d left',
    },
    {
      icon: Search,
      title: 'Risk Identification & Evidence',
      summary: 'Zero speculative findings—every issue cites observed data.',
      points: [
        'Findings include severity (Critical to Informational), confidence level, affected resource, and raw observed evidence.',
        'Explains what was detected, why it matters, and exact steps to remediate.',
      ],
      sample: 'finding.evidence -> "Header strict-transport-security absent"',
    },
    {
      icon: RefreshCw,
      title: 'Security Posture Changes',
      summary: 'Spot silent regressions after deployments or host migrations.',
      points: [
        'Automatically compares each completed scan against the previous baseline snapshot.',
        'Highlights added or removed security headers, certificate renewals, and new public exposures.',
      ],
      sample: 'diff(prev, curr) -> "Security header removed: content-security-policy"',
    },
    {
      icon: Bell,
      title: 'Actionable Notifications',
      summary: 'Stay informed without alert fatigue.',
      points: [
        'Configurable alerts for critical/high findings, TLS expiration warnings, configuration changes, and failed scans.',
        'Centralized notification feed plus transactional email alert preferences.',
      ],
      sample: 'alert.rule -> notify on Critical, High, TLS <= 30d, Scan Failed',
    },
    {
      icon: FileText,
      title: 'Client-Ready Reports',
      summary: 'Demonstrate ongoing security oversight to stakeholders.',
      points: [
        'Generate structured website security posture reports for any monitoring window.',
        'Download clean multi-page PDFs with optional agency white-labeling on Agency tiers.',
      ],
      sample: 'report.export("pdf", { whiteLabel: true, windowDays: 30 })',
    },
    {
      icon: Users,
      title: 'Agency Workflows & Tenant Isolation',
      summary: 'Built for multi-person technical teams.',
      points: [
        'Owner, Admin, and Member role-based access control within isolated agency workspaces.',
        'Complete audit trail logging website additions, manual scans, finding reviews, and role changes.',
      ],
      sample: 'tenant.scope(agencyId) -> strict workspace isolation enforced',
    },
  ];

  return (
    <div>
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto">
          <p className="text-xs font-mono font-medium text-[#F47B20]">Features</p>
          <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white max-w-3xl leading-[1.12]">
            Everything agencies need to keep client websites healthy.
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A5AE] max-w-2xl">
            Built around clear workflows—from adding an authorized domain to resolving findings and
            sharing client reports.
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-[#FAFAF9]">
        <div className="max-w-[1200px] mx-auto space-y-4 sm:space-y-5">
          {sections.map((sec) => {
            const Icon = sec.icon;
            return (
              <div
                key={sec.title}
                className="bg-white border border-[#EAEAEA] rounded-[12px] p-4 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-center"
              >
                <div className="lg:col-span-4 flex items-start gap-3.5 sm:gap-4">
                  <div className="w-10 h-10 rounded-[10px] bg-[#FFF4E9] text-[#F47B20] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display font-semibold text-base sm:text-lg text-[#202124]">
                      {sec.title}
                    </h2>
                    <p className="mt-1 text-sm text-[#777777]">{sec.summary}</p>
                  </div>
                </div>
                <div className="lg:col-span-4 space-y-1.5 sm:space-y-2 text-sm text-[#555555]">
                  {sec.points.map((pt) => (
                    <p key={pt} className="leading-relaxed">
                      {pt}
                    </p>
                  ))}
                </div>
                <div className="lg:col-span-4 min-w-0">
                  <pre className="p-3 sm:p-3.5 rounded-[10px] bg-[#141519] text-xs font-mono text-[#E5E7EB] overflow-x-auto whitespace-pre-wrap break-words">
                    {sec.sample}
                  </pre>
                </div>
              </div>
            );
          })}

          <div className="pt-4 sm:pt-8 text-center">
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer"
            >
              <span>Create Your Agency Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function PricingPage({
  plans,
  navigate,
}: {
  plans: PlanConfig[];
  navigate: (to: string) => void;
}) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');

  return (
    <div>
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row md:items-end justify-between gap-5 md:gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-mono font-medium text-[#F47B20]">Pricing in Ethiopian Birr (ETB)</p>
            <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white leading-[1.12]">
              Transparent security packages built for Ethiopian businesses
            </h1>
            <p className="mt-3 text-sm text-[#A1A5AE]">
              Choose a monthly or discounted annual plan in ETB based on the number of websites you
              need monitored and reported. Every workspace starts with a 14-day evaluation.
            </p>
          </div>
          <div className="inline-flex max-w-full overflow-x-auto items-center gap-1 p-1 bg-[#1B1D22] border border-white/10 rounded-[10px] self-start">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 sm:px-4 py-2 min-h-[38px] text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap ${
                billingCycle === 'monthly' ? 'bg-[#F47B20] text-white' : 'text-[#A1A5AE]'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`px-3 sm:px-4 py-2 min-h-[38px] text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap ${
                billingCycle === 'annual' ? 'bg-[#F47B20] text-white' : 'text-[#A1A5AE]'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-[#0B0C0F] bg-[radial-gradient(ellipse_55%_42%_at_50%_0%,rgba(244,123,32,0.16)_0%,transparent_72%)] text-white">
        <div className="max-w-[1200px] mx-auto">
          <PricingTierGrid plans={plans} billingCycle={billingCycle} navigate={navigate} />

          <div className="mt-10 md:mt-14 bg-[#111216] border border-white/10 rounded-[14px] overflow-hidden">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-white/10">
              <h2 className="font-display font-bold text-base sm:text-lg text-white">
                Plan limits &amp; capabilities comparison
              </h2>
            </div>

            {/* Mobile compact comparison specs */}
            <div className="md:hidden divide-y divide-white/10">
              {plans.map((p) => (
                <div key={p.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-sm text-white">
                      {p.name}
                      {p.locked ? ' (Locked)' : ''}
                    </span>
                    {!p.locked && p.highlighted && (
                      <span className="text-[11px] font-mono text-[#FFA756]">Recommended</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-[8px] bg-[#16181F]">
                      <span className="text-[#8D929C] block text-[11px]">Websites</span>
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {p.maxWebsites}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-[8px] bg-[#16181F]">
                      <span className="text-[#8D929C] block text-[11px]">Team Seats</span>
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {p.maxTeamMembers}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-[8px] bg-[#16181F]">
                      <span className="text-[#8D929C] block text-[11px]">Min Interval</span>
                      <span className="font-semibold text-[#D4D7DF]">
                        {p.allowedFrequencies.includes('hourly')
                          ? 'Hourly'
                          : p.allowedFrequencies.includes('every_6h')
                          ? 'Every 6h'
                          : 'Daily'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-[8px] bg-[#16181F]">
                      <span className="text-[#8D929C] block text-[11px]">Retention</span>
                      <span className="font-semibold text-[#D4D7DF] tabular-nums">
                        {p.historyDays} days
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[#A1A5AE]">
                    White-label PDF reports:{' '}
                    <span className={p.whiteLabelReports ? 'text-[#F47B20] font-medium' : 'text-[#737882]'}>
                      {p.whiteLabelReports ? 'Included' : 'Not included'}
                    </span>
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Comparison Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#15171D] text-xs font-medium text-[#A1A5AE]">
                    <th className="py-3.5 px-6">Specification</th>
                    {plans.map((p) => (
                      <th key={p.id} className="py-3.5 px-4 text-center text-white">
                        {p.name}
                        {p.locked && (
                          <span className="ml-1.5 text-[11px] font-mono font-normal text-[#9CA3AF]">
                            (Locked)
                          </span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-[#D4D7DF]">
                  <tr>
                    <td className="py-3.5 px-6 font-medium text-white">Websites monitored</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3.5 px-4 text-center tabular-nums font-mono text-xs">
                        {p.maxWebsites}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3.5 px-6 font-medium text-white">Team members</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3.5 px-4 text-center tabular-nums font-mono text-xs">
                        {p.maxTeamMembers}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3.5 px-6 font-medium text-white">Minimum scan interval</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3.5 px-4 text-center text-xs text-[#A1A5AE]">
                        {p.allowedFrequencies.includes('hourly')
                          ? 'Hourly'
                          : p.allowedFrequencies.includes('every_6h')
                          ? 'Every 6h'
                          : 'Daily'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3.5 px-6 font-medium text-white">History retention</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3.5 px-4 text-center tabular-nums text-xs text-[#A1A5AE]">
                        {p.historyDays} days
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3.5 px-6 font-medium text-white">White-label PDF reports</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3.5 px-4 text-center text-xs">
                        {p.whiteLabelReports ? (
                          <span className="text-[#F47B20] font-medium">Included</span>
                        ) : (
                          <span className="text-[#737882]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ResourcesPage({ navigate }: { navigate: (to: string) => void }) {
  const guides = [
    {
      category: 'HTTP Headers',
      title: 'Implementing HSTS and Content-Security-Policy without breaking client sites',
      summary:
        'Start with report-friendly CSP directives and verify HTTPS redirects across subdomains before enabling long-duration Strict-Transport-Security.',
      snippet: 'Strict-Transport-Security: max-age=31536000; includeSubDomains',
    },
    {
      category: 'DNS Security',
      title: 'Why agencies should publish SPF and DMARC on every client domain',
      summary:
        'Even websites that do not send marketing email can be spoofed. Publishing SPF and a DMARC record protects client domain reputation.',
      snippet: 'v=DMARC1; p=quarantine; rua=mailto:security@clientdomain.com',
    },
    {
      category: 'Deployment Hygiene',
      title: 'Preventing .env, .git, and JavaScript source map exposure in production',
      summary:
        'Ensure your web server denies dotfile paths and configure frontend build pipelines to keep .map files out of public static buckets.',
      snippet: 'location ~ /\\. { deny all; return 404; }',
    },
    {
      category: 'Governance',
      title: 'Responsible Authorization & Passive Monitoring Policy',
      summary:
        'TEKORA strictly permits monitoring of domains owned by your agency or covered by explicit client authorization. Active exploitation is prohibited.',
      snippet: 'Passive Checks Only · SSRF-Protected DNS & IP Validation',
    },
  ];

  return (
    <div>
      <section className="bg-tekora-grid-dark text-white py-10 sm:py-12 md:py-20 px-4 sm:px-6 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto">
          <p className="text-xs font-mono font-medium text-[#F47B20]">Resources</p>
          <h1 className="mt-2 font-display font-bold text-[clamp(1.85rem,4vw,2.35rem)] md:text-4xl tracking-[-0.02em] text-white max-w-3xl leading-[1.12]">
            Practical security guides for agencies
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A5AE] max-w-2xl">
            Plain-language reference notes explaining the checks TEKORA monitors and how to resolve
            common findings safely.
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-16 px-4 sm:px-6 bg-[#FAFAF9]">
        <div className="max-w-[1200px] mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {guides.map((g) => (
              <article
                key={g.title}
                className="bg-white border border-[#EAEAEA] rounded-[12px] p-5 sm:p-7 flex flex-col justify-between min-w-0"
              >
                <div>
                  <p className="text-xs font-mono font-medium text-[#DD6412]">{g.category}</p>
                  <h2 className="mt-2 font-display font-semibold text-base sm:text-lg text-[#202124]">
                    {g.title}
                  </h2>
                  <p className="mt-2.5 sm:mt-3 text-sm text-[#555555] leading-relaxed">{g.summary}</p>
                </div>
                <pre className="mt-4 sm:mt-5 p-3 sm:p-3.5 rounded-[10px] bg-[#141519] text-xs font-mono text-[#E5E7EB] overflow-x-auto whitespace-pre-wrap break-words">
                  {g.snippet}
                </pre>
              </article>
            ))}
          </div>

          <div className="mt-8 sm:mt-12 bg-white border border-[#EAEAEA] rounded-[12px] p-5 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
            <div className="flex items-start gap-3.5 sm:gap-4">
              <div className="w-10 h-10 rounded-[10px] bg-[#FFF4E9] text-[#F47B20] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-base text-[#202124]">
                  Ready to inspect your first client website?
                </h3>
                <p className="mt-1 text-sm text-[#555555]">
                  Start your Free Trial and run a real passive security assessment in seconds.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="w-full md:w-auto min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[#F47B20] hover:bg-[#DD6412] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Get Started
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
