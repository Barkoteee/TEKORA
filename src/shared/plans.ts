import { PlanConfig, PlanId } from './types.ts';

export const DEFAULT_PLANS: PlanConfig[] = [
  {
    id: 'essential',
    name: 'Essential',
    targetAudience: 'For Ethiopian SMEs & single-site owners',
    description:
      'Dependable security posture visibility and scheduled passive checks for a flagship company website.',
    monthlyPriceEtb: 7500,
    annualMonthlyPriceEtb: 6000,
    maxWebsites: 2,
    maxTeamMembers: 2,
    allowedFrequencies: ['daily', 'weekly'],
    historyDays: 30,
    whiteLabelReports: false,
    prioritySupport: false,
    locked: false,
    features: [
      'Up to 2 monitored websites',
      'Daily or weekly automated checks',
      'TLS expiry, security headers & DNS audits',
      'Downloadable TEKORA PDF report',
      '30-day scan & finding history',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    targetAudience: 'For growing businesses & web studios',
    description:
      'High-frequency external monitoring, configuration drift alerts, and full client-ready PDF reporting.',
    monthlyPriceEtb: 18500,
    annualMonthlyPriceEtb: 14800,
    maxWebsites: 10,
    maxTeamMembers: 5,
    allowedFrequencies: ['hourly', 'every_6h', 'daily', 'weekly'],
    historyDays: 90,
    whiteLabelReports: false,
    prioritySupport: false,
    highlighted: true,
    locked: false,
    features: [
      'Up to 10 monitored websites',
      'Hourly & 6-hour continuous monitoring',
      'TLS & header configuration drift alerts',
      'Up to 5 team members with workspace access',
      '90-day history & full PDF security reports',
    ],
  },
  {
    id: 'agency_enterprise',
    name: 'Agency & Enterprise',
    targetAudience: 'For web agencies, banks & multi-brand teams',
    description:
      'Centralized multi-client oversight, role-based access control, white-label reports, and priority support.',
    monthlyPriceEtb: 42500,
    annualMonthlyPriceEtb: 34000,
    maxWebsites: 40,
    maxTeamMembers: 20,
    allowedFrequencies: ['hourly', 'every_6h', 'daily', 'weekly'],
    historyDays: 365,
    whiteLabelReports: true,
    prioritySupport: true,
    locked: false,
    features: [
      'Up to 40 monitored websites',
      'Up to 20 team members with RBAC',
      'Client portfolio grouping & audit trails',
      'White-label PDF reports & 1-year history',
      'Priority engineering & recheck support',
    ],
  },
];

export function normalizePlanId(planId?: string): PlanId {
  switch (planId) {
    case 'essential':
    case 'free_trial':
      return 'essential';
    case 'business':
    case 'solo':
    case 'studio':
      return 'business';
    case 'agency_enterprise':
    case 'agency':
    case 'agency_plus':
      return 'agency_enterprise';
    default:
      return 'essential';
  }
}

export function getPlanById(plans: PlanConfig[], planId: PlanId | string): PlanConfig {
  const normalized = normalizePlanId(planId);
  return plans.find((p) => p.id === normalized) || plans[0];
}

export function formatEtb(amount: number): string {
  return `${Math.round(Number(amount || 0)).toLocaleString('en-US')} ETB`;
}
