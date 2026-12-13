import fs from 'fs';
import crypto from 'crypto';
import {
  DeepAuditKind,
  DeepAuditRecord,
  Finding,
  ONE_TIME_DEEP_AUDIT_PRICE_ETB,
  ONE_TIME_SCAN_PRICE_ETB,
  OneTimeOrderWorkflowStatus,
  OneTimeScan,
  OneTimeScanOrder,
  OneTimeScanTier,
  ScanResult,
  SecurityReport,
} from '../shared/types.ts';
import { runDeepAuditAnalysis } from './deepAuditAnalyzer.ts';
import {
  buildAvailabilityAndTlsSummaries,
  generateSecurityAssessmentPdfBuffer,
  readReportPdfFromDisk,
  REPORT_TEMPLATE_VERSION,
  reportPdfExists,
  resolveSafePdfPath,
  saveReportPdfToDisk,
} from './pdfReport.ts';
import { runPassiveWebsiteScan, validatePublicUrl } from './scanner.ts';
import { addAuditLog, generateId, loadState, saveState } from './store.ts';

function generateOneTimeReferenceCode(): string {
  const yr = new Date().getFullYear();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `OTS-${yr}-${suffix}`;
}

export function buildPdfReportModelFromOneTimeScan(scan: OneTimeScan): {
  report: SecurityReport;
  syntheticScan: ScanResult;
} {
  const syntheticScan: ScanResult = {
    id: scan.id,
    agencyId: scan.agencyId,
    websiteId: scan.id,
    trigger: 'manual',
    status: scan.status === 'Failed' ? 'failed' : 'completed',
    startedAt: scan.createdAt,
    completedAt: scan.completedAt,
    durationMs: scan.durationMs,
    errorMessage: scan.errorMessage,
    posture: scan.posture,
    httpStatusCode: scan.httpStatusCode,
    resolvedIp: scan.resolvedIp,
    categories: scan.categories,
    changesDetected: [],
    snapshot: scan.snapshot,
    findingsCreated: scan.findings.length,
    findingsResolved: 0,
  };

  const { availabilitySummary, tlsSummary } = buildAvailabilityAndTlsSummaries(syntheticScan);

  const report: SecurityReport = {
    id: scan.id,
    agencyId: scan.agencyId,
    websiteId: scan.id,
    websiteName: scan.websiteName,
    websiteUrl: scan.normalizedUrl,
    clientName: scan.submittedByName,
    businessType: scan.agencyName,
    contactEmail: scan.submittedByEmail,
    assessmentRef: scan.referenceCode,
    scanId: scan.id,
    version: 1,
    templateVersion: REPORT_TEMPLATE_VERSION,
    availabilitySummary,
    tlsSummary,
    categoriesSnapshot: scan.categories,
    periodStart: scan.createdAt,
    periodEnd: scan.completedAt,
    whiteLabel: false,
    brandName: 'TEKORA One-Time Security Scan Report',
    posture: scan.posture,
    executiveSummary:
      scan.status === 'Failed'
        ? `TEKORA attempted an authorized one-time passive security scan of ${scan.websiteName} (${scan.normalizedUrl}), but the target could not be completed cleanly (${scan.errorMessage || 'Network timeout or blocked target'}).`
        : `TEKORA completed an authorized one-time passive external security scan of ${scan.websiteName} (${scan.normalizedUrl}) under reference ${scan.referenceCode}. Observed posture is ${scan.posture} with ${scan.findings.length} open item(s) identified across HTTPS/TLS, HTTP security headers, DNS protection policies, public file exposure, and cookie flags.`,
    scopeNotes:
      scan.scopeNotes ||
      `Standalone one-time passive external check on ${scan.normalizedUrl}, confirmed authorized by ${scan.submittedByName} (${scan.submittedByEmail}). Independent from monthly monitoring subscriptions.`,
    methodology:
      'One-time non-intrusive external passive scan inspecting HTTPS/TLS certificates, security headers, DNS SPF/DMARC/CAA, publicly exposed setup files, and response cookie flags.',
    limitations:
      'Scope & Limitations: This standalone one-time report reflects passive external observations recorded at the time of inspection. It does not include authenticated testing, source-code auditing, or intrusive exploitation, and does not replace a full manual penetration test.',
    checkBreakdown: scan.checkBreakdown,
    summary: { ...scan.summary, scansInPeriod: 1 },
    findingsSnapshot: scan.findings,
    scansSnapshot: [
      {
        id: scan.id,
        startedAt: scan.createdAt,
        completedAt: scan.completedAt,
        status: scan.status === 'Failed' ? 'failed' : 'completed',
        posture: scan.posture,
        durationMs: scan.durationMs,
        httpStatusCode: scan.httpStatusCode,
      },
    ],
    createdBy: scan.submittedByName,
    createdAt: scan.completedAt,
  };

  return { report, syntheticScan };
}

export async function getOrBuildOneTimeScanPdf(scan: OneTimeScan): Promise<Buffer> {
  if (
    scan.pdfFileName &&
    reportPdfExists(scan.pdfFileName) &&
    scan.templateVersion === REPORT_TEMPLATE_VERSION
  ) {
    return readReportPdfFromDisk(scan.pdfFileName);
  }

  const { report, syntheticScan } = buildPdfReportModelFromOneTimeScan(scan);
  const buffer = generateSecurityAssessmentPdfBuffer({
    report,
    request: null,
    latestScan: syntheticScan,
  });

  scan.pdfFileName = saveReportPdfToDisk(`ots-${scan.id}`, buffer);
  scan.templateVersion = REPORT_TEMPLATE_VERSION;
  await saveState();
  return buffer;
}

export async function runStandaloneOneTimeScan(params: {
  agencyId: string;
  agencyName: string;
  actorUserId: string;
  actorName: string;
  actorEmail: string;
  websiteName: string;
  websiteUrl: string;
  authorizationConfirmed: boolean;
  scopeNotes?: string;
}): Promise<OneTimeScan> {
  if (!params.authorizationConfirmed) {
    throw new Error('You must confirm domain ownership or written owner authorization before scanning.');
  }
  const cleanName = params.websiteName.trim();
  if (cleanName.length < 2) {
    throw new Error('Please enter a valid website name.');
  }

  const parsedUrl = validatePublicUrl(params.websiteUrl);
  const normalizedUrl = parsedUrl.toString();
  const hostname = parsedUrl.hostname.toLowerCase();

  const scanId = generateId('ots');
  const referenceCode = generateOneTimeReferenceCode();
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();

  const engineOut = await runPassiveWebsiteScan(normalizedUrl);
  const completedAt = new Date().toISOString();
  const durationMs = Math.max(1, Date.now() - startedMs);

  const findings: Finding[] = engineOut.findings.map((draft) => ({
    id: generateId('otsf'),
    agencyId: params.agencyId,
    websiteId: scanId,
    websiteName: cleanName,
    websiteUrl: normalizedUrl,
    ruleKey: draft.ruleKey,
    category: draft.category,
    title: draft.title,
    severity: draft.severity,
    status: 'Open',
    confidence: draft.confidence,
    affectedResource: draft.affectedResource,
    detectionMethod: draft.detectionMethod,
    whatDetected: draft.whatDetected,
    whyMatters: draft.whyMatters,
    evidence: draft.evidence,
    remediation: draft.remediation,
    detectedAt: completedAt,
    lastSeenAt: completedAt,
    history: [
      {
        id: generateId('otsh'),
        timestamp: completedAt,
        action: 'detected',
        actorName: 'TEKORA One-Time Scanner',
        note: `Detected during standalone one-time scan (${referenceCode}).`,
      },
    ],
  }));

  let passed = 0;
  let failed = 0;
  let inconclusive = 0;
  let notApplicable = 0;
  for (const cat of engineOut.categories) {
    for (const item of cat.items) {
      if (item.status === 'pass') passed++;
      else if (item.status === 'fail' || item.status === 'warning') failed++;
      else if (item.status === 'inconclusive') inconclusive++;
      else if (item.status === 'not_applicable') notApplicable++;
    }
  }

  const scanRecord: OneTimeScan = {
    id: scanId,
    referenceCode,
    agencyId: params.agencyId,
    agencyName: params.agencyName,
    submittedByUserId: params.actorUserId,
    submittedByName: params.actorName,
    submittedByEmail: params.actorEmail,
    websiteName: cleanName,
    websiteUrl: params.websiteUrl.trim(),
    normalizedUrl,
    hostname,
    authorizationConfirmed: true,
    scopeNotes: params.scopeNotes?.trim() || undefined,
    status: engineOut.status === 'failed' ? 'Failed' : 'Completed',
    errorMessage: engineOut.errorMessage,
    posture: engineOut.posture,
    httpStatusCode: engineOut.httpStatusCode,
    resolvedIp: engineOut.resolvedIp,
    durationMs,
    categories: engineOut.categories,
    findings,
    snapshot: engineOut.snapshot,
    summary: {
      critical: findings.filter((f) => f.severity === 'Critical').length,
      high: findings.filter((f) => f.severity === 'High').length,
      medium: findings.filter((f) => f.severity === 'Medium').length,
      low: findings.filter((f) => f.severity === 'Low').length,
      informational: findings.filter((f) => f.severity === 'Informational').length,
    },
    checkBreakdown: { passed, failed, inconclusive, notApplicable },
    createdAt: startedAt,
    completedAt,
    updatedAt: completedAt,
  };

  // Pre-render isolated PDF report immediately
  const { report, syntheticScan } = buildPdfReportModelFromOneTimeScan(scanRecord);
  const pdfBuffer = generateSecurityAssessmentPdfBuffer({
    report,
    request: null,
    latestScan: syntheticScan,
  });
  scanRecord.pdfFileName = saveReportPdfToDisk(`ots-${scanRecord.id}`, pdfBuffer);
  scanRecord.templateVersion = REPORT_TEMPLATE_VERSION;

  const state = loadState();
  state.oneTimeScans.unshift(scanRecord);
  if (state.oneTimeScans.length > 1000) {
    state.oneTimeScans = state.oneTimeScans.slice(0, 1000);
  }

  addAuditLog(state, {
    agencyId: params.agencyId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    action: 'one_time_scan.completed',
    target: `${cleanName} (${normalizedUrl})`,
    details: `One-time scan ${referenceCode} finished (${scanRecord.posture}; ${findings.length} finding(s)).`,
  });

  await saveState();
  return scanRecord;
}

export async function rescanStandaloneOneTimeScan(params: {
  scanId: string;
  actorUserId: string;
  actorName: string;
}): Promise<OneTimeScan> {
  const state = loadState();
  const existing = state.oneTimeScans.find((s) => s.id === params.scanId);
  if (!existing) {
    throw new Error('One-time scan record not found.');
  }

  const startedMs = Date.now();
  const engineOut = await runPassiveWebsiteScan(existing.normalizedUrl, existing.snapshot);
  const completedAt = new Date().toISOString();
  const durationMs = Math.max(1, Date.now() - startedMs);

  const findings: Finding[] = engineOut.findings.map((draft) => ({
    id: generateId('otsf'),
    agencyId: existing.agencyId,
    websiteId: existing.id,
    websiteName: existing.websiteName,
    websiteUrl: existing.normalizedUrl,
    ruleKey: draft.ruleKey,
    category: draft.category,
    title: draft.title,
    severity: draft.severity,
    status: 'Open',
    confidence: draft.confidence,
    affectedResource: draft.affectedResource,
    detectionMethod: draft.detectionMethod,
    whatDetected: draft.whatDetected,
    whyMatters: draft.whyMatters,
    evidence: draft.evidence,
    remediation: draft.remediation,
    detectedAt: completedAt,
    lastSeenAt: completedAt,
    history: [
      {
        id: generateId('otsh'),
        timestamp: completedAt,
        action: 'rechecked',
        actorName: params.actorName,
        note: `Re-scanned via One-Time Scan Management (${existing.referenceCode}).`,
      },
    ],
  }));

  let passed = 0;
  let failed = 0;
  let inconclusive = 0;
  let notApplicable = 0;
  for (const cat of engineOut.categories) {
    for (const item of cat.items) {
      if (item.status === 'pass') passed++;
      else if (item.status === 'fail' || item.status === 'warning') failed++;
      else if (item.status === 'inconclusive') inconclusive++;
      else if (item.status === 'not_applicable') notApplicable++;
    }
  }

  existing.status = engineOut.status === 'failed' ? 'Failed' : 'Completed';
  existing.errorMessage = engineOut.errorMessage;
  existing.posture = engineOut.posture;
  existing.httpStatusCode = engineOut.httpStatusCode;
  existing.resolvedIp = engineOut.resolvedIp;
  existing.durationMs = durationMs;
  existing.categories = engineOut.categories;
  existing.findings = findings;
  existing.snapshot = engineOut.snapshot;
  existing.summary = {
    critical: findings.filter((f) => f.severity === 'Critical').length,
    high: findings.filter((f) => f.severity === 'High').length,
    medium: findings.filter((f) => f.severity === 'Medium').length,
    low: findings.filter((f) => f.severity === 'Low').length,
    informational: findings.filter((f) => f.severity === 'Informational').length,
  };
  existing.checkBreakdown = { passed, failed, inconclusive, notApplicable };
  existing.completedAt = completedAt;
  existing.updatedAt = completedAt;
  existing.reviewedByName = params.actorName;
  existing.reviewedAt = completedAt;

  const { report, syntheticScan } = buildPdfReportModelFromOneTimeScan(existing);
  const pdfBuffer = generateSecurityAssessmentPdfBuffer({
    report,
    request: null,
    latestScan: syntheticScan,
  });
  existing.pdfFileName = saveReportPdfToDisk(`ots-${existing.id}`, pdfBuffer);
  existing.templateVersion = REPORT_TEMPLATE_VERSION;

  addAuditLog(state, {
    agencyId: existing.agencyId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    action: 'one_time_scan.rescanned',
    target: `${existing.referenceCode} (${existing.websiteName})`,
    details: `Re-scanned (${existing.posture}; ${findings.length} finding(s)).`,
  });

  await saveState();
  return existing;
}

export function deleteStoredOneTimeScanPdf(pdfFileName?: string) {
  if (!pdfFileName) return;
  try {
    const resolved = resolveSafePdfPath(pdfFileName);
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Ignore safe delete failure
  }
}

// =========================================================================
// ONE-TIME SCAN ORDER WORKFLOW (4,500 ETB EXTERNAL · 6,500 ETB DEEP AUDIT)
// =========================================================================

const MANDATORY_AUTH_STATEMENT =
  'I confirm that I own this website or have explicit authorization from its owner to request this security assessment.';

const VALID_DEEP_AUDIT_KINDS: DeepAuditKind[] = ['firestore_rules', 'supabase_rls', 'package_json'];
const MAX_DEEP_AUDIT_CONTENT_CHARS = 200_000;

const activeOrderScanJobs = new Set<string>();

export function resolveOneTimeTierPricing(tier?: OneTimeScanTier): {
  scanTier: OneTimeScanTier;
  priceEtb: number;
  label: string;
} {
  if (tier === 'deep_audit') {
    return {
      scanTier: 'deep_audit',
      priceEtb: ONE_TIME_DEEP_AUDIT_PRICE_ETB,
      label: 'Full Deep Audit',
    };
  }
  return {
    scanTier: 'external',
    priceEtb: ONE_TIME_SCAN_PRICE_ETB,
    label: 'External Surface Scan',
  };
}

export function sanitizeOneTimeOrderForClient(order: OneTimeScanOrder): OneTimeScanOrder {
  if (!('pendingDeepAuditContent' in order) || order.pendingDeepAuditContent === undefined) {
    return order;
  }
  const { pendingDeepAuditContent: _stripped, ...rest } = order;
  return rest;
}

function generateOneTimeOrderRefCode(): string {
  const yr = new Date().getFullYear();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TEK-OTS-${yr}-${suffix}`;
}

function appendOrderHistory(
  order: OneTimeScanOrder,
  status: OneTimeOrderWorkflowStatus,
  actorUserId: string,
  actorName: string,
  note: string
) {
  order.statusHistory.push({
    id: generateId('otsh'),
    timestamp: new Date().toISOString(),
    status,
    actorUserId,
    actorName,
    note,
  });
}

export function createOneTimeScanOrder(params: {
  agencyId: string;
  agencyName: string;
  userId: string;
  customerName: string;
  businessName: string;
  contactEmail: string;
  websiteUrl: string;
  additionalInfo?: string;
  scanTier?: OneTimeScanTier;
  deepAuditKind?: DeepAuditKind;
  deepAuditContent?: string;
  authorizationConfirmed: boolean;
  idempotencyKey?: string;
}): { order: OneTimeScanOrder; deduplicated: boolean } {
  if (!params.authorizationConfirmed) {
    throw new Error(
      'You must confirm that you own this website or have explicit authorization from its owner.'
    );
  }

  const businessName = params.businessName.trim();
  if (businessName.length < 2) {
    throw new Error('Please enter a valid business or organization name.');
  }

  const contactEmail = params.contactEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw new Error('Please enter a valid contact email address.');
  }

  const parsedUrl = validatePublicUrl(params.websiteUrl);
  const normalizedUrl = parsedUrl.toString();
  const hostname = parsedUrl.hostname.toLowerCase();
  const cleanIdem = typeof params.idempotencyKey === 'string' ? params.idempotencyKey.trim().slice(0, 80) : '';

  const tierInfo = resolveOneTimeTierPricing(params.scanTier);
  const deepAuditKind: DeepAuditKind | undefined =
    tierInfo.scanTier === 'deep_audit'
      ? params.deepAuditKind && VALID_DEEP_AUDIT_KINDS.includes(params.deepAuditKind)
        ? params.deepAuditKind
        : 'firestore_rules'
      : undefined;
  const trimmedDeepContent =
    tierInfo.scanTier === 'deep_audit' && typeof params.deepAuditContent === 'string'
      ? params.deepAuditContent.trim()
      : '';
  if (trimmedDeepContent.length > MAX_DEEP_AUDIT_CONTENT_CHARS) {
    throw new Error('Attached deep audit file exceeds the 200 KB size limit.');
  }

  const state = loadState();

  // Deduplication 1: Matching idempotency key for same agency
  if (cleanIdem) {
    const existingByIdem = state.oneTimeScanOrders.find(
      (o) => o.agencyId === params.agencyId && o.idempotencyKey === cleanIdem
    );
    if (existingByIdem) {
      return { order: existingByIdem, deduplicated: true };
    }
  }

  // Deduplication 2: Active/in-progress unpaid or running order for the same domain & tier in this agency
  const activeStatuses: OneTimeOrderWorkflowStatus[] = [
    'Order received',
    'Awaiting payment',
    'Payment confirmed',
    'Scan queued',
    'Scanning',
    'Analyzing findings',
  ];
  const existingActive = state.oneTimeScanOrders.find(
    (o) =>
      o.agencyId === params.agencyId &&
      o.normalizedUrl === normalizedUrl &&
      (o.scanTier || 'external') === tierInfo.scanTier &&
      activeStatuses.includes(o.workflowStatus)
  );
  if (existingActive) {
    return { order: existingActive, deduplicated: true };
  }

  const now = new Date().toISOString();
  const order: OneTimeScanOrder = {
    id: generateId('otord'),
    referenceCode: generateOneTimeOrderRefCode(),
    idempotencyKey: cleanIdem || undefined,
    agencyId: params.agencyId,
    agencyName: params.agencyName,
    userId: params.userId,
    customerName: params.customerName,
    businessName,
    contactEmail,
    websiteUrl: params.websiteUrl.trim(),
    normalizedUrl,
    hostname,
    additionalInfo: params.additionalInfo?.trim().slice(0, 1000) || undefined,
    scanTier: tierInfo.scanTier,
    deepAuditKind,
    deepAuditAttached: Boolean(trimmedDeepContent),
    pendingDeepAuditContent: trimmedDeepContent || undefined,
    priceEtb: tierInfo.priceEtb,
    authorizationConfirmed: true,
    authorizationStatement: MANDATORY_AUTH_STATEMENT,
    authorizationConfirmedAt: now,
    authorizationConfirmedByUserId: params.userId,
    authorizationTargetDomain: hostname,
    paymentStatus: 'Awaiting payment',
    paymentMethod: 'manual_bank_transfer',
    workflowStatus: 'Awaiting payment',
    categories: [],
    findings: [],
    summary: { critical: 0, high: 0, medium: 0, low: 0, informational: 0 },
    checkBreakdown: { passed: 0, failed: 0, inconclusive: 0, notApplicable: 0 },
    statusHistory: [],
    scanHistory: [],
    createdAt: now,
    updatedAt: now,
  };

  appendOrderHistory(
    order,
    'Order received',
    params.userId,
    params.customerName,
    `${tierInfo.label} order created for ${hostname} (${tierInfo.priceEtb.toLocaleString()} ETB). Authorization confirmed.`
  );
  appendOrderHistory(
    order,
    'Awaiting payment',
    params.userId,
    params.customerName,
    `Awaiting ${tierInfo.priceEtb.toLocaleString()} ETB one-time payment confirmation before scanning begins.`
  );

  state.oneTimeScanOrders.unshift(order);
  if (state.oneTimeScanOrders.length > 1000) {
    state.oneTimeScanOrders = state.oneTimeScanOrders.slice(0, 1000);
  }

  addAuditLog(state, {
    agencyId: params.agencyId,
    actorUserId: params.userId,
    actorName: params.customerName,
    action: 'one_time_order.created',
    target: `${order.referenceCode} (${normalizedUrl})`,
    details: `${tierInfo.label} order placed for ${tierInfo.priceEtb} ETB. Authorization recorded for domain ${hostname}.`,
  });

  return { order, deduplicated: false };
}

export async function submitOneTimeOrderPaymentReference(params: {
  orderId: string;
  agencyId: string;
  actorUserId: string;
  actorName: string;
  paymentReference: string;
  paymentNote?: string;
}): Promise<OneTimeScanOrder> {
  const state = loadState();
  const order = state.oneTimeScanOrders.find(
    (o) => o.id === params.orderId && o.agencyId === params.agencyId
  );
  if (!order) {
    throw new Error('One-time scan order not found.');
  }
  if (order.paymentStatus === 'Payment confirmed') {
    return order;
  }
  if (order.workflowStatus === 'Rejected') {
    throw new Error('This order was rejected and cannot accept payment details.');
  }

  const ref = params.paymentReference.trim();
  if (ref.length < 3) {
    throw new Error('Please enter a valid payment or bank transfer reference.');
  }

  const now = new Date().toISOString();
  order.paymentReference = ref.slice(0, 120);
  order.paymentNote = params.paymentNote?.trim().slice(0, 500) || undefined;
  order.paymentSubmittedAt = now;
  order.updatedAt = now;

  appendOrderHistory(
    order,
    'Awaiting payment',
    params.actorUserId,
    params.actorName,
    `Customer submitted payment reference "${order.paymentReference}". Pending administrator verification.`
  );

  addAuditLog(state, {
    agencyId: order.agencyId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    action: 'one_time_order.payment_reference_submitted',
    target: `${order.referenceCode} (${order.hostname})`,
    details: `Customer submitted transfer reference ${order.paymentReference}.`,
  });

  await saveState();
  return order;
}

export async function adminConfirmOneTimeOrderPayment(params: {
  orderId: string;
  adminUserId: string;
  adminName: string;
  adminNotes?: string;
  waiveFee?: boolean;
}): Promise<OneTimeScanOrder> {
  const state = loadState();
  const order = state.oneTimeScanOrders.find((o) => o.id === params.orderId);
  if (!order) {
    throw new Error('One-time scan order not found.');
  }
  if (!order.authorizationConfirmed) {
    throw new Error('Cannot confirm order without verified owner authorization.');
  }
  if (order.workflowStatus === 'Rejected') {
    throw new Error('Rejected orders cannot be confirmed.');
  }
  if (order.paymentStatus === 'Payment confirmed') {
    return order;
  }

  const now = new Date().toISOString();
  const waived = params.waiveFee === true;
  if (waived) {
    order.priceEtb = 0;
    order.feeWaived = true;
  }
  order.paymentStatus = 'Payment confirmed';
  order.paymentConfirmedByUserId = params.adminUserId;
  order.paymentConfirmedByName = params.adminName;
  order.paymentConfirmedAt = now;
  order.approvedByUserId = params.adminUserId;
  order.approvedByName = params.adminName;
  order.approvedAt = now;
  if (typeof params.adminNotes === 'string' && params.adminNotes.trim()) {
    order.adminNotes = params.adminNotes.trim();
  }
  if (order.workflowStatus === 'Order received' || order.workflowStatus === 'Awaiting payment') {
    order.workflowStatus = 'Payment confirmed';
  }
  order.updatedAt = now;

  appendOrderHistory(
    order,
    'Payment confirmed',
    params.adminUserId,
    params.adminName,
    waived
      ? `Promotional fee waived (0 ETB) and approved by administrator (${params.adminName}). Ready to scan.`
      : `Payment of ${order.priceEtb.toLocaleString()} ETB confirmed by administrator (${params.adminName}). Ready to scan.`
  );

  addAuditLog(state, {
    agencyId: order.agencyId,
    actorUserId: params.adminUserId,
    actorName: params.adminName,
    action: waived ? 'admin.one_time_order_fee_waived' : 'admin.one_time_order_payment_confirmed',
    target: `${order.referenceCode} (${order.hostname})`,
    details: waived
      ? 'Promotional 0 ETB fee waiver confirmed by administrator.'
      : `Confirmed ${order.priceEtb} ETB payment receipt.`,
  });

  await saveState();
  return order;
}

export async function adminRejectOneTimeOrder(params: {
  orderId: string;
  adminUserId: string;
  adminName: string;
  reason: string;
}): Promise<OneTimeScanOrder> {
  const state = loadState();
  const order = state.oneTimeScanOrders.find((o) => o.id === params.orderId);
  if (!order) {
    throw new Error('One-time scan order not found.');
  }
  if (activeOrderScanJobs.has(order.id)) {
    throw new Error('Cannot reject an order while its scan job is actively running.');
  }

  const now = new Date().toISOString();
  const reason = params.reason.trim() || 'Request rejected by TEKORA administrator.';
  order.workflowStatus = 'Rejected';
  order.paymentStatus = 'Rejected';
  order.rejectionReason = reason;
  order.updatedAt = now;

  appendOrderHistory(
    order,
    'Rejected',
    params.adminUserId,
    params.adminName,
    `Order rejected: ${reason}`
  );

  addAuditLog(state, {
    agencyId: order.agencyId,
    actorUserId: params.adminUserId,
    actorName: params.adminName,
    action: 'admin.one_time_order_rejected',
    target: `${order.referenceCode} (${order.hostname})`,
    details: `Rejected: ${reason}`,
  });

  await saveState();
  return order;
}

export function buildPdfReportModelFromOrder(order: OneTimeScanOrder): {
  report: SecurityReport;
  syntheticScan: ScanResult;
} {
  const completedAt = order.scanCompletedAt || order.updatedAt;
  const startedAt = order.scanStartedAt || order.createdAt;
  const posture = order.posture || 'Warning';
  const tierInfo = resolveOneTimeTierPricing(order.scanTier);

  const deepFindingsAsReportFindings: Finding[] = (order.deepAuditFindings || []).map((df) => ({
    id: df.id,
    agencyId: order.agencyId,
    websiteId: order.id,
    websiteName: order.businessName,
    websiteUrl: order.normalizedUrl,
    ruleKey: df.ruleKey,
    category: 'public_exposure',
    title: `[Deep Audit] ${df.title}`,
    severity: df.severity,
    status: 'Open',
    confidence: 'High',
    affectedResource: df.lineHint
      ? `${order.deepAuditKind || 'config'} (${df.lineHint})`
      : order.deepAuditKind || 'internal configuration',
    detectionMethod: `TEKORA Deep Audit (${order.deepAuditKind || 'config'})`,
    whatDetected: df.whyMatters,
    whyMatters: df.whyMatters,
    evidence: df.snippet || df.whyMatters,
    remediation: df.remediation,
    detectedAt: completedAt,
    lastSeenAt: completedAt,
    history: [],
  }));

  const combinedFindings = [...order.findings, ...deepFindingsAsReportFindings];
  const combinedSummary = {
    critical: combinedFindings.filter((f) => f.severity === 'Critical').length,
    high: combinedFindings.filter((f) => f.severity === 'High').length,
    medium: combinedFindings.filter((f) => f.severity === 'Medium').length,
    low: combinedFindings.filter((f) => f.severity === 'Low').length,
    informational: combinedFindings.filter((f) => f.severity === 'Informational').length,
    scansInPeriod: Math.max(1, order.scanHistory.length),
  };

  const syntheticScan: ScanResult = {
    id: order.id,
    agencyId: order.agencyId,
    websiteId: order.id,
    trigger: 'manual',
    status: order.workflowStatus === 'Failed' ? 'failed' : 'completed',
    startedAt,
    completedAt,
    durationMs: order.durationMs || 0,
    errorMessage: order.errorMessage,
    posture,
    httpStatusCode: order.httpStatusCode,
    resolvedIp: order.resolvedIp,
    categories: order.categories,
    changesDetected: [],
    snapshot: order.snapshot,
    findingsCreated: combinedFindings.length,
    findingsResolved: 0,
  };

  const { availabilitySummary, tlsSummary } = buildAvailabilityAndTlsSummaries(syntheticScan);
  const priceLabel = order.feeWaived
    ? 'Promotional Waived (0 ETB)'
    : `${order.priceEtb.toLocaleString()} ETB`;

  const report: SecurityReport = {
    id: order.id,
    agencyId: order.agencyId,
    websiteId: order.id,
    websiteName: order.businessName,
    websiteUrl: order.normalizedUrl,
    clientName: order.customerName,
    businessType: `${tierInfo.label} (${priceLabel})`,
    contactEmail: order.contactEmail,
    assessmentRef: order.referenceCode,
    scanId: order.id,
    version: Math.max(1, order.scanHistory.length),
    templateVersion: REPORT_TEMPLATE_VERSION,
    availabilitySummary,
    tlsSummary,
    categoriesSnapshot: order.categories,
    periodStart: startedAt,
    periodEnd: completedAt,
    whiteLabel: false,
    brandName:
      tierInfo.scanTier === 'deep_audit'
        ? 'TEKORA Full Deep Audit Security Report'
        : 'TEKORA One-Time Website Security Scan Report',
    posture,
    executiveSummary:
      order.workflowStatus === 'Failed'
        ? `TEKORA attempted an authorized ${tierInfo.label.toLowerCase()} of ${order.businessName} (${order.normalizedUrl}) under order ${order.referenceCode}, but the scan could not complete cleanly (${order.errorMessage || 'Network timeout or target blocked'}).`
        : tierInfo.scanTier === 'deep_audit'
        ? `TEKORA completed an authorized Full Deep Audit (External Surface Scan + Internal Configuration Audit) of ${order.businessName} (${order.normalizedUrl}) under order reference ${order.referenceCode}. Observed overall posture is ${posture} with ${combinedFindings.length} open item(s) across live web exposure and analyzed backend rules/dependencies.`
        : `TEKORA completed an authorized Professional One-Time Website Security Assessment of ${order.businessName} (${order.normalizedUrl}) under order reference ${order.referenceCode}. Observed overall posture is ${posture} with ${combinedFindings.length} open item(s) identified across HTTPS/TLS, HTTP security headers, technology exposure and version intelligence, DNS policies, public resource checks, and cookies.`,
    scopeNotes: `Order ${order.referenceCode} (${tierInfo.label} · ${priceLabel}). Domain ownership/authorization confirmed on ${new Date(
      order.authorizationConfirmedAt
    ).toLocaleString()} by ${order.customerName} (${order.contactEmail}) for target ${order.authorizationTargetDomain}.${
      order.additionalInfo ? ` Notes: ${order.additionalInfo}` : ''
    }`,
    methodology:
      tierInfo.scanTier === 'deep_audit'
        ? 'Authorized non-intrusive external passive assessment (TLS, HTTP headers, CORS, DNS, exposed backups & redacted public secrets) combined with static rule/dependency auditing (Firestore Security Rules, Supabase/PostgreSQL RLS policies, and OSV npm CVE matching).'
        : 'Authorized non-intrusive external passive assessment inspecting HTTPS/TLS certificates, HTTP security headers, CORS headers, passive technology banners, DNS SPF/DMARC/CAA records, publicly exposed backups/secrets, and response cookie flags.',
    limitations:
      tierInfo.scanTier === 'deep_audit'
        ? 'Important Limitations: Deep Audit evaluates live external exposure alongside user-provided security rules, SQL RLS policies, or package manifests without modifying production data. Interactive business logic exploitation outside provided files requires manual penetration testing.'
        : 'Important Limitations: This is an external passive website security assessment and not a full manual penetration test or guarantee that a website is completely secure. Authenticated areas, internal servers, database rules, and source code are outside the scope of this passive inspection.',
    checkBreakdown: order.checkBreakdown,
    summary: combinedSummary,
    findingsSnapshot: combinedFindings,
    scansSnapshot: [
      {
        id: order.id,
        startedAt,
        completedAt,
        status: order.workflowStatus === 'Failed' ? 'failed' : 'completed',
        posture,
        durationMs: order.durationMs || 0,
        httpStatusCode: order.httpStatusCode,
      },
    ],
    createdBy: order.approvedByName || order.customerName,
    createdAt: completedAt,
  };

  return { report, syntheticScan };
}

export async function getOrBuildOneTimeOrderPdf(order: OneTimeScanOrder): Promise<Buffer> {
  if (order.workflowStatus !== 'Report generated') {
    throw new Error('PDF report is only available once the security scan report has been generated.');
  }

  if (
    order.pdfFileName &&
    reportPdfExists(order.pdfFileName) &&
    order.templateVersion === REPORT_TEMPLATE_VERSION
  ) {
    return readReportPdfFromDisk(order.pdfFileName);
  }

  const { report, syntheticScan } = buildPdfReportModelFromOrder(order);
  const buffer = generateSecurityAssessmentPdfBuffer({
    report,
    request: null,
    latestScan: syntheticScan,
  });

  order.pdfFileName = saveReportPdfToDisk(`otsord-${order.id}`, buffer);
  order.templateVersion = REPORT_TEMPLATE_VERSION;
  await saveState();
  return buffer;
}

export async function attachAndRunDeepAuditForOrder(params: {
  orderId: string;
  agencyId?: string;
  actorUserId: string;
  actorName: string;
  deepAuditKind: DeepAuditKind;
  content: string;
}): Promise<OneTimeScanOrder> {
  const state = loadState();
  const order = state.oneTimeScanOrders.find((o) =>
    params.agencyId
      ? o.id === params.orderId && o.agencyId === params.agencyId
      : o.id === params.orderId
  );
  if (!order) {
    throw new Error('One-time scan order not found.');
  }
  if ((order.scanTier || 'external') !== 'deep_audit') {
    throw new Error('Internal Deep Audit attachment applies only to Full Deep Audit orders.');
  }
  if (order.workflowStatus === 'Rejected') {
    throw new Error('Rejected orders cannot accept Deep Audit inputs.');
  }
  if (!VALID_DEEP_AUDIT_KINDS.includes(params.deepAuditKind)) {
    throw new Error('Unsupported deep audit target kind.');
  }
  const trimmed = params.content.trim();
  if (trimmed.length < 10) {
    throw new Error('Please provide your rules, RLS SQL policies, or package.json content.');
  }
  if (trimmed.length > MAX_DEEP_AUDIT_CONTENT_CHARS) {
    throw new Error('Input exceeds the 200 KB limit.');
  }

  order.deepAuditKind = params.deepAuditKind;
  order.deepAuditAttached = true;

  // Before payment confirmation, hold only until admin confirms and launches the scan job
  if (order.paymentStatus !== 'Payment confirmed') {
    order.pendingDeepAuditContent = trimmed;
    order.updatedAt = new Date().toISOString();
    appendOrderHistory(
      order,
      order.workflowStatus,
      params.actorUserId,
      params.actorName,
      `Attached ${params.deepAuditKind} input for Deep Audit execution upon payment confirmation.`
    );
    await saveState();
    return order;
  }

  // Payment confirmed: run static/OSV analysis immediately and save sanitized findings + record
  const analysis = await runDeepAuditAnalysis(params.deepAuditKind, trimmed);
  const record: DeepAuditRecord = {
    id: generateId('da'),
    agencyId: order.agencyId,
    createdByUserId: params.actorUserId,
    createdByName: params.actorName,
    kind: params.deepAuditKind,
    targetLabel: `${order.businessName} (${order.referenceCode})`,
    posture: analysis.posture,
    summary: analysis.summary,
    findings: analysis.findings,
    passedNotes: analysis.passedNotes,
    dependencyStats: analysis.dependencyStats,
    createdAt: new Date().toISOString(),
  };

  state.deepAudits.unshift(record);
  if (state.deepAudits.length > 500) {
    state.deepAudits = state.deepAudits.slice(0, 500);
  }

  order.deepAuditRecordId = record.id;
  order.deepAuditFindings = analysis.findings;
  order.deepAuditPassedNotes = analysis.passedNotes;
  order.deepAuditPosture = analysis.posture;
  delete order.pendingDeepAuditContent;
  order.updatedAt = new Date().toISOString();

  if (order.posture === 'Critical' || analysis.posture === 'Critical') {
    order.posture = 'Critical';
  } else if (order.posture === 'Warning' || analysis.posture === 'Warning') {
    order.posture = 'Warning';
  }

  if (order.workflowStatus === 'Report generated') {
    const { report, syntheticScan } = buildPdfReportModelFromOrder(order);
    const pdfBuffer = generateSecurityAssessmentPdfBuffer({
      report,
      request: null,
      latestScan: syntheticScan,
    });
    order.pdfFileName = saveReportPdfToDisk(`otsord-${order.id}`, pdfBuffer);
    order.templateVersion = REPORT_TEMPLATE_VERSION;
  }

  appendOrderHistory(
    order,
    order.workflowStatus,
    params.actorUserId,
    params.actorName,
    `Completed ${params.deepAuditKind} Deep Audit analysis (${analysis.posture}, ${analysis.findings.length} finding(s)).`
  );
  addAuditLog(state, {
    agencyId: order.agencyId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    action: 'one_time_order.deep_audit_analyzed',
    target: `${order.referenceCode} (${order.hostname})`,
    details: `Deep audit (${params.deepAuditKind}) finished: ${analysis.posture}, ${analysis.findings.length} finding(s).`,
  });

  await saveState();
  return order;
}

export async function startOneTimeOrderScanJob(params: {
  orderId: string;
  adminUserId: string;
  adminName: string;
}): Promise<OneTimeScanOrder> {
  const state = loadState();
  const order = state.oneTimeScanOrders.find((o) => o.id === params.orderId);
  if (!order) {
    throw new Error('One-time scan order not found.');
  }
  if (!order.authorizationConfirmed) {
    throw new Error('Authorization confirmation is required before running a scan.');
  }
  if (order.paymentStatus !== 'Payment confirmed') {
    throw new Error(
      `Payment (${order.priceEtb.toLocaleString()} ETB) must be confirmed before starting this scan.`
    );
  }
  if (order.workflowStatus === 'Rejected') {
    throw new Error('Rejected orders cannot be scanned.');
  }
  if (
    activeOrderScanJobs.has(order.id) ||
    order.workflowStatus === 'Scan queued' ||
    order.workflowStatus === 'Scanning' ||
    order.workflowStatus === 'Analyzing findings'
  ) {
    return order;
  }

  activeOrderScanJobs.add(order.id);
  const startedAt = new Date().toISOString();
  order.workflowStatus = 'Scan queued';
  order.scanStartedAt = startedAt;
  order.errorMessage = undefined;
  order.updatedAt = startedAt;

  appendOrderHistory(
    order,
    'Scan queued',
    params.adminUserId,
    params.adminName,
    `Scan queued by TEKORA administrator (${params.adminName}).`
  );
  addAuditLog(state, {
    agencyId: order.agencyId,
    actorUserId: params.adminUserId,
    actorName: params.adminName,
    action: 'admin.one_time_order_scan_queued',
    target: `${order.referenceCode} (${order.normalizedUrl})`,
    details: 'Authorized & paid one-time scan job queued.',
  });
  await saveState();

  const runJob = async () => {
    const startedMs = Date.now();
    try {
      // Stage: Scanning
      order.workflowStatus = 'Scanning';
      order.updatedAt = new Date().toISOString();
      appendOrderHistory(
        order,
        'Scanning',
        params.adminUserId,
        params.adminName,
        `Running live non-intrusive external checks against ${order.normalizedUrl}.`
      );
      await saveState();

      const engineOut = await runPassiveWebsiteScan(order.normalizedUrl, order.snapshot);

      // Stage: Analyzing findings
      order.workflowStatus = 'Analyzing findings';
      order.updatedAt = new Date().toISOString();
      appendOrderHistory(
        order,
        'Analyzing findings',
        params.adminUserId,
        params.adminName,
        'Classifying severity, formatting plain-language recommendations, and compiling PDF report.'
      );
      await saveState();

      // Run attached Deep Audit analysis if present for Full Deep Audit orders
      if (
        (order.scanTier || 'external') === 'deep_audit' &&
        order.pendingDeepAuditContent &&
        order.deepAuditKind
      ) {
        const analysis = await runDeepAuditAnalysis(
          order.deepAuditKind,
          order.pendingDeepAuditContent
        );
        const daRecord: DeepAuditRecord = {
          id: generateId('da'),
          agencyId: order.agencyId,
          createdByUserId: order.userId,
          createdByName: order.customerName,
          kind: order.deepAuditKind,
          targetLabel: `${order.businessName} (${order.referenceCode})`,
          posture: analysis.posture,
          summary: analysis.summary,
          findings: analysis.findings,
          passedNotes: analysis.passedNotes,
          dependencyStats: analysis.dependencyStats,
          createdAt: new Date().toISOString(),
        };
        state.deepAudits.unshift(daRecord);
        if (state.deepAudits.length > 500) {
          state.deepAudits = state.deepAudits.slice(0, 500);
        }
        order.deepAuditRecordId = daRecord.id;
        order.deepAuditFindings = analysis.findings;
        order.deepAuditPassedNotes = analysis.passedNotes;
        order.deepAuditPosture = analysis.posture;
        delete order.pendingDeepAuditContent;
      }

      const completedAt = new Date().toISOString();
      const durationMs = Math.max(1, Date.now() - startedMs);

      const findings: Finding[] = engineOut.findings.map((draft) => ({
        id: generateId('otof'),
        agencyId: order.agencyId,
        websiteId: order.id,
        websiteName: order.businessName,
        websiteUrl: order.normalizedUrl,
        ruleKey: draft.ruleKey,
        category: draft.category,
        title: draft.title,
        severity: draft.severity,
        status: 'Open',
        confidence: draft.confidence,
        affectedResource: draft.affectedResource,
        detectionMethod: draft.detectionMethod,
        whatDetected: draft.whatDetected,
        whyMatters: draft.whyMatters,
        evidence: draft.evidence,
        remediation: draft.remediation,
        detectedAt: completedAt,
        lastSeenAt: completedAt,
        history: [
          {
            id: generateId('otfh'),
            timestamp: completedAt,
            action: 'detected',
            actorName: 'TEKORA One-Time Scanner',
            note: `Detected during authorized one-time scan (${order.referenceCode}).`,
          },
        ],
      }));

      let passed = 0;
      let failed = 0;
      let inconclusive = 0;
      let notApplicable = 0;
      for (const cat of engineOut.categories) {
        for (const item of cat.items) {
          if (item.status === 'pass') passed++;
          else if (item.status === 'fail' || item.status === 'warning') failed++;
          else if (item.status === 'inconclusive') inconclusive++;
          else if (item.status === 'not_applicable') notApplicable++;
        }
      }

      let overallPosture = engineOut.posture;
      if (order.deepAuditPosture === 'Critical') {
        overallPosture = 'Critical';
      } else if (order.deepAuditPosture === 'Warning' && overallPosture === 'Healthy') {
        overallPosture = 'Warning';
      }

      order.errorMessage = engineOut.errorMessage;
      order.posture = overallPosture;
      order.httpStatusCode = engineOut.httpStatusCode;
      order.resolvedIp = engineOut.resolvedIp;
      order.durationMs = durationMs;
      order.categories = engineOut.categories;
      order.findings = findings;
      order.snapshot = engineOut.snapshot;
      order.summary = {
        critical: findings.filter((f) => f.severity === 'Critical').length,
        high: findings.filter((f) => f.severity === 'High').length,
        medium: findings.filter((f) => f.severity === 'Medium').length,
        low: findings.filter((f) => f.severity === 'Low').length,
        informational: findings.filter((f) => f.severity === 'Informational').length,
      };
      order.checkBreakdown = { passed, failed, inconclusive, notApplicable };
      order.scanCompletedAt = completedAt;
      order.updatedAt = completedAt;
      order.scanHistory.unshift({
        id: generateId('otshist'),
        startedAt,
        completedAt,
        triggeredByName: params.adminName,
        posture: overallPosture,
        findingsCount: findings.length + (order.deepAuditFindings?.length || 0),
        durationMs,
      });

      if (engineOut.status === 'failed') {
        order.workflowStatus = 'Failed';
        appendOrderHistory(
          order,
          'Failed',
          params.adminUserId,
          params.adminName,
          engineOut.errorMessage || 'Scan could not reach target cleanly.'
        );
        addAuditLog(state, {
          agencyId: order.agencyId,
          actorUserId: params.adminUserId,
          actorName: params.adminName,
          action: 'admin.one_time_order_scan_failed',
          target: `${order.referenceCode} (${order.normalizedUrl})`,
          details: order.errorMessage || 'Target unreachable.',
        });
      } else {
        // Generate real PDF report
        const { report, syntheticScan } = buildPdfReportModelFromOrder(order);
        const pdfBuffer = generateSecurityAssessmentPdfBuffer({
          report,
          request: null,
          latestScan: syntheticScan,
        });
        order.pdfFileName = saveReportPdfToDisk(`otsord-${order.id}`, pdfBuffer);
        order.templateVersion = REPORT_TEMPLATE_VERSION;
        order.workflowStatus = 'Report generated';
        appendOrderHistory(
          order,
          'Report generated',
          params.adminUserId,
          params.adminName,
          `Completed scan (${overallPosture}, ${findings.length + (order.deepAuditFindings?.length || 0)} finding(s)) and generated downloadable PDF report.`
        );
        addAuditLog(state, {
          agencyId: order.agencyId,
          actorUserId: params.adminUserId,
          actorName: params.adminName,
          action: 'admin.one_time_order_report_generated',
          target: `${order.referenceCode} (${order.normalizedUrl})`,
          details: `Completed (${overallPosture}; ${findings.length} external + ${order.deepAuditFindings?.length || 0} deep audit finding(s)). PDF ready.`,
        });
      }

      await saveState();
    } catch (err: any) {
      const failTime = new Date().toISOString();
      const failMsg = String(err?.message || 'Unexpected error during one-time scan execution.');
      order.workflowStatus = 'Failed';
      order.errorMessage = failMsg;
      order.scanCompletedAt = failTime;
      order.updatedAt = failTime;
      appendOrderHistory(
        order,
        'Failed',
        params.adminUserId,
        params.adminName,
        failMsg
      );
      await saveState();
    } finally {
      activeOrderScanJobs.delete(order.id);
    }
  };

  if (process.env.VERCEL) {
    await runJob();
  } else {
    setImmediate(runJob);
  }

  return order;
}

