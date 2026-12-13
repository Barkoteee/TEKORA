export type Role = 'Owner' | 'Admin' | 'Member';

export type PlanId = 'essential' | 'business' | 'agency_enterprise';

export type BillingCycle = 'monthly' | 'annual';

export type MonitoringFrequency = 'hourly' | 'every_6h' | 'daily' | 'weekly';

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Informational';

export type FindingStatus = 'Open' | 'Reviewed' | 'Resolved';

export type SecurityPosture = 'Healthy' | 'Warning' | 'Critical' | 'Pending' | 'Failed';

export type CheckCategory =
  | 'https_tls'
  | 'security_headers'
  | 'dns_config'
  | 'public_exposure'
  | 'cookie_security'
  | 'config_changes';

export interface PlanConfig {
  id: PlanId;
  name: string;
  targetAudience: string;
  description: string;
  monthlyPriceEtb: number;
  annualMonthlyPriceEtb: number;
  maxWebsites: number;
  maxTeamMembers: number;
  allowedFrequencies: MonitoringFrequency[];
  historyDays: number;
  whiteLabelReports: boolean;
  prioritySupport: boolean;
  highlighted?: boolean;
  locked?: boolean;
  features: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  emailVerified: boolean;
  isPlatformAdmin?: boolean;
  verificationToken?: string;
  resetToken?: string;
  resetTokenExpiresAt?: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isPlatformAdmin?: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface NotificationPreferences {
  emailOnCritical: boolean;
  emailOnHigh: boolean;
  emailOnTlsExpiry: boolean;
  emailOnConfigChange: boolean;
  emailOnScanFailure: boolean;
  digestFrequency: 'immediate' | 'daily' | 'off';
}

export interface SecurityPreferences {
  requireAuthorizationConfirmation: boolean;
  autoResolveFixedFindings: boolean;
  sessionTimeoutHours: number;
  enforceStrongPasswords: boolean;
}

export interface Agency {
  id: string;
  name: string;
  website?: string;
  contactEmail: string;
  country?: string;
  whiteLabelBrandName?: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  subscriptionStatus: 'active' | 'trialing' | 'past_due';
  trialEndsAt?: string;
  notificationPreferences: NotificationPreferences;
  securityPreferences: SecurityPreferences;
  createdAt: string;
}

export interface AgencyMembership {
  id: string;
  agencyId: string;
  userId: string;
  email: string;
  name: string;
  role: Role;
  status: 'active' | 'invited';
  invitedAt: string;
  joinedAt?: string;
}

export interface Website {
  id: string;
  agencyId: string;
  name: string;
  url: string;
  hostname: string;
  clientName?: string;
  frequency: MonitoringFrequency;
  authorizedByUserId: string;
  authorizedConfirmedAt: string;
  posture: SecurityPosture;
  lastScanAt?: string;
  nextScanAt: string;
  lastScanId?: string;
  criticalCount: number;
  highCount: number;
  warningCount: number;
  passedCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CheckItemStatus =
  | 'pass'
  | 'warning'
  | 'fail'
  | 'info'
  | 'inconclusive'
  | 'not_applicable';

export interface CategoryCheckItem {
  key: string;
  label: string;
  status: CheckItemStatus;
  summary: string;
  evidence: string;
  detectionMethod?: string;
}

export interface CategoryAssessment {
  category: CheckCategory;
  title: string;
  status: 'pass' | 'warning' | 'fail' | 'info' | 'inconclusive' | 'not_applicable';
  passedCount: number;
  issueCount: number;
  inconclusiveCount?: number;
  notApplicableCount?: number;
  items: CategoryCheckItem[];
}

export interface ScanSnapshot {
  finalUrl: string;
  statusCode: number;
  tlsProtocol?: string;
  tlsIssuer?: string;
  tlsValidTo?: string;
  tlsDaysRemaining?: number;
  tlsAuthorized?: boolean;
  headers: Record<string, string>;
  spfPresent: boolean;
  dmarcPresent: boolean;
  caaPresent: boolean;
  exposedPaths: string[];
  sourceMapsExposed: string[];
}

export interface ScanResult {
  id: string;
  agencyId: string;
  websiteId: string;
  trigger: 'manual' | 'scheduled' | 'recheck';
  status: 'completed' | 'failed';
  startedAt: string;
  completedAt: string;
  durationMs: number;
  errorMessage?: string;
  posture: SecurityPosture;
  httpStatusCode?: number;
  resolvedIp?: string;
  categories: CategoryAssessment[];
  changesDetected: string[];
  snapshot?: ScanSnapshot;
  findingsCreated: number;
  findingsResolved: number;
}

export interface FindingHistoryEntry {
  id: string;
  timestamp: string;
  action: 'detected' | 'reconfirmed' | 'reviewed' | 'resolved' | 'reopened' | 'rechecked';
  actorName: string;
  note: string;
}

export interface Finding {
  id: string;
  agencyId: string;
  websiteId: string;
  websiteName: string;
  websiteUrl: string;
  ruleKey: string;
  category: CheckCategory;
  title: string;
  severity: Severity;
  status: FindingStatus;
  confidence: 'High' | 'Medium' | 'Low';
  affectedResource: string;
  detectionMethod?: string;
  assessmentRequestId?: string;
  whatDetected: string;
  whyMatters: string;
  evidence: string;
  remediation: string;
  detectedAt: string;
  lastSeenAt: string;
  resolvedAt?: string;
  reviewedBy?: string;
  history: FindingHistoryEntry[];
}

export interface NotificationItem {
  id: string;
  agencyId: string;
  websiteId?: string;
  websiteName?: string;
  findingId?: string;
  type: 'critical_finding' | 'high_finding' | 'tls_expiry' | 'config_change' | 'scan_failed';
  title: string;
  message: string;
  read: boolean;
  emailQueued: boolean;
  createdAt: string;
}

export interface EmailOutboxEntry {
  id: string;
  agencyId: string;
  to: string;
  subject: string;
  preview: string;
  kind: 'verification' | 'password_reset' | 'security_alert' | 'team_invite';
  actionUrl?: string;
  createdAt: string;
}

export interface SecurityReport {
  id: string;
  agencyId: string;
  websiteId: string;
  websiteName: string;
  websiteUrl: string;
  clientName?: string;
  businessType?: string;
  contactEmail?: string;
  contactPhone?: string;
  assessmentRequestId?: string;
  assessmentRef?: string;
  scanId?: string;
  version?: number;
  templateVersion?: string;
  dataFingerprint?: string;
  coreFingerprint?: string;
  pdfFileName?: string;
  availabilitySummary?: string;
  tlsSummary?: string;
  categoriesSnapshot?: CategoryAssessment[];
  periodStart: string;
  periodEnd: string;
  whiteLabel: boolean;
  brandName: string;
  posture: SecurityPosture;
  executiveSummary?: string;
  scopeNotes?: string;
  methodology?: string;
  limitations?: string;
  checkBreakdown?: {
    passed: number;
    failed: number;
    inconclusive: number;
    notApplicable: number;
  };
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    informational: number;
    scansInPeriod: number;
  };
  findingsSnapshot: Finding[];
  scansSnapshot: Pick<ScanResult, 'id' | 'startedAt' | 'completedAt' | 'status' | 'posture' | 'durationMs' | 'httpStatusCode'>[];
  createdBy: string;
  createdAt: string;
}

export interface BillingInvoice {
  id: string;
  agencyId: string;
  planId: PlanId;
  planName: string;
  billingCycle: BillingCycle;
  amountEtb: number;
  status: 'paid' | 'trial' | 'upcoming';
  issuedAt: string;
  periodLabel: string;
}

export interface AuditLogEntry {
  id: string;
  agencyId: string;
  actorUserId: string;
  actorName: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export type AssessmentRequestStatus =
  | 'New'
  | 'Under Review'
  | 'Awaiting Authorization'
  | 'Approved'
  | 'In Progress'
  | 'Completed'
  | 'Rejected';

export interface Company {
  id: string;
  name: string;
  businessType: string;
  websiteUrl: string;
  country: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  companyId: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  country: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthorizationRecord {
  id: string;
  assessmentRequestId: string;
  websiteUrl: string;
  submittedAuthorizationConfirmed: boolean;
  submittedAt: string;
  verifiedByUserId?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationMethod?: string;
  scopeApproved: boolean;
  scopeNotes?: string;
}

export interface InternalNote {
  id: string;
  authorUserId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface AssessmentProgressItem {
  id: string;
  timestamp: string;
  actorName: string;
  label: string;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  note?: string;
}

export interface AssessmentRequest {
  id: string;
  referenceCode: string;
  customerId: string;
  companyId: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  websiteUrl: string;
  normalizedUrl: string;
  businessType: string;
  description: string;
  authorizationConfirmed: boolean;
  status: AssessmentRequestStatus;
  authorizationRecordId: string;
  websiteId?: string;
  latestScanId?: string;
  reportIds: string[];
  internalNotes: InternalNote[];
  progressLog: AssessmentProgressItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  company?: string;
  phone?: string;
  subject: string;
  message: string;
  status: 'New' | 'Reviewed' | 'Replied';
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type OneTimeScanStatus = 'Completed' | 'Failed' | 'Blocked';

export interface OneTimeScan {
  id: string;
  referenceCode: string;
  agencyId: string;
  agencyName: string;
  submittedByUserId: string;
  submittedByName: string;
  submittedByEmail: string;
  websiteName: string;
  websiteUrl: string;
  normalizedUrl: string;
  hostname: string;
  authorizationConfirmed: boolean;
  scopeNotes?: string;
  status: OneTimeScanStatus;
  errorMessage?: string;
  posture: SecurityPosture;
  httpStatusCode?: number;
  resolvedIp?: string;
  durationMs: number;
  categories: CategoryAssessment[];
  findings: Finding[];
  snapshot?: ScanSnapshot;
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    informational: number;
  };
  checkBreakdown: {
    passed: number;
    failed: number;
    inconclusive: number;
    notApplicable: number;
  };
  pdfFileName?: string;
  templateVersion?: string;
  adminNotes?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  completedAt: string;
  updatedAt: string;
}

export type OneTimeScanTier = 'external' | 'deep_audit';

export const ONE_TIME_SCAN_PRICE_ETB = 4500;
export const ONE_TIME_DEEP_AUDIT_PRICE_ETB = 6500;

export type OneTimeOrderWorkflowStatus =
  | 'Order received'
  | 'Awaiting payment'
  | 'Payment confirmed'
  | 'Scan queued'
  | 'Scanning'
  | 'Analyzing findings'
  | 'Report generated'
  | 'Failed'
  | 'Rejected';

export type OneTimeOrderPaymentStatus =
  | 'Awaiting payment'
  | 'Payment confirmed'
  | 'Rejected';

export interface OneTimeOrderHistoryEntry {
  id: string;
  timestamp: string;
  status: OneTimeOrderWorkflowStatus;
  actorUserId: string;
  actorName: string;
  note: string;
}

export interface OneTimeScanOrder {
  id: string;
  referenceCode: string;
  idempotencyKey?: string;
  agencyId: string;
  agencyName: string;
  userId: string;
  customerName: string;
  businessName: string;
  contactEmail: string;
  websiteUrl: string;
  normalizedUrl: string;
  hostname: string;
  additionalInfo?: string;
  scanTier?: OneTimeScanTier;
  deepAuditKind?: DeepAuditKind;
  deepAuditAttached?: boolean;
  pendingDeepAuditContent?: string;
  deepAuditRecordId?: string;
  deepAuditFindings?: DeepAuditFinding[];
  deepAuditPassedNotes?: string[];
  deepAuditPosture?: SecurityPosture;
  priceEtb: number;
  feeWaived?: boolean;
  authorizationConfirmed: boolean;
  authorizationStatement: string;
  authorizationConfirmedAt: string;
  authorizationConfirmedByUserId: string;
  authorizationTargetDomain: string;
  paymentStatus: OneTimeOrderPaymentStatus;
  paymentMethod: 'manual_bank_transfer';
  paymentReference?: string;
  paymentNote?: string;
  paymentSubmittedAt?: string;
  paymentConfirmedByUserId?: string;
  paymentConfirmedByName?: string;
  paymentConfirmedAt?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  workflowStatus: OneTimeOrderWorkflowStatus;
  adminNotes?: string;
  scanStartedAt?: string;
  scanCompletedAt?: string;
  durationMs?: number;
  errorMessage?: string;
  posture?: SecurityPosture;
  httpStatusCode?: number;
  resolvedIp?: string;
  categories: CategoryAssessment[];
  findings: Finding[];
  snapshot?: ScanSnapshot;
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    informational: number;
  };
  checkBreakdown: {
    passed: number;
    failed: number;
    inconclusive: number;
    notApplicable: number;
  };
  pdfFileName?: string;
  templateVersion?: string;
  statusHistory: OneTimeOrderHistoryEntry[];
  scanHistory: {
    id: string;
    startedAt: string;
    completedAt: string;
    triggeredByName: string;
    posture: SecurityPosture;
    findingsCount: number;
    durationMs: number;
  }[];
  createdAt: string;
  updatedAt: string;
}

export type DeepAuditKind = 'firestore_rules' | 'supabase_rls' | 'package_json';

export interface DeepAuditFinding {
  id: string;
  ruleKey: string;
  title: string;
  severity: Severity;
  lineHint?: string;
  snippet?: string;
  whyMatters: string;
  remediation: string;
}

export interface DeepAuditRecord {
  id: string;
  agencyId: string;
  createdByUserId: string;
  createdByName: string;
  kind: DeepAuditKind;
  targetLabel: string;
  posture: SecurityPosture;
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    informational: number;
    passedChecks: number;
  };
  findings: DeepAuditFinding[];
  passedNotes: string[];
  dependencyStats?: {
    totalChecked: number;
    vulnerablePackages: number;
    source: 'osv_live' | 'offline_fallback';
  };
  createdAt: string;
}

