import {
  Finding,
  MonitoringFrequency,
  NotificationItem,
  ScanResult,
  Website,
} from '../shared/types.ts';
import { addAuditLog, generateId, loadState, queueOutboxEmail, saveState } from './store.ts';
import { runPassiveWebsiteScan } from './scanner.ts';

export function computeNextScanAt(frequency: MonitoringFrequency, from = new Date()): string {
  const msMap: Record<MonitoringFrequency, number> = {
    hourly: 60 * 60 * 1000,
    every_6h: 6 * 60 * 60 * 1000,
    daily: 24 * 60 * 60 * 1000,
    weekly: 7 * 24 * 60 * 60 * 1000,
  };
  return new Date(from.getTime() + (msMap[frequency] || msMap.daily)).toISOString();
}

function pushNotification(
  agencyId: string,
  website: Website,
  payload: Omit<NotificationItem, 'id' | 'agencyId' | 'read' | 'createdAt' | 'websiteId' | 'websiteName'>
) {
  const state = loadState();
  const agency = state.agencies.find((a) => a.id === agencyId);
  const prefs = agency?.notificationPreferences;

  let shouldEmail = false;
  if (prefs && prefs.digestFrequency !== 'off') {
    if (payload.type === 'critical_finding' && prefs.emailOnCritical) shouldEmail = true;
    if (payload.type === 'high_finding' && prefs.emailOnHigh) shouldEmail = true;
    if (payload.type === 'tls_expiry' && prefs.emailOnTlsExpiry) shouldEmail = true;
    if (payload.type === 'config_change' && prefs.emailOnConfigChange) shouldEmail = true;
    if (payload.type === 'scan_failed' && prefs.emailOnScanFailure) shouldEmail = true;
  }

  const notif: NotificationItem = {
    id: generateId('ntf'),
    agencyId,
    websiteId: website.id,
    websiteName: website.name,
    read: false,
    ...payload,
    emailQueued: shouldEmail,
    createdAt: new Date().toISOString(),
  };
  state.notifications.unshift(notif);
  if (state.notifications.length > 500) {
    state.notifications = state.notifications.slice(0, 500);
  }

  if (shouldEmail && agency) {
    queueOutboxEmail(state, {
      agencyId,
      to: agency.contactEmail,
      subject: `[TEKORA Alert] ${payload.title} — ${website.name}`,
      preview: payload.message,
      kind: 'security_alert',
      actionUrl: `/app/websites/${website.id}`,
    });
  }
}

export async function executeWebsiteScan(params: {
  websiteId: string;
  agencyId: string;
  trigger: 'manual' | 'scheduled' | 'recheck';
  actorName: string;
  actorUserId?: string;
  assessmentRequestId?: string;
}): Promise<{ scan: ScanResult; website: Website }> {
  const state = loadState();
  const website = state.websites.find(
    (w) => w.id === params.websiteId && w.agencyId === params.agencyId
  );
  if (!website) {
    throw new Error('Website not found in your agency.');
  }
  const agency = state.agencies.find((a) => a.id === params.agencyId);

  const prevScan = state.scans.find(
    (s) => s.websiteId === website.id && s.agencyId === params.agencyId && s.status === 'completed'
  );

  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const engineOut = await runPassiveWebsiteScan(website.url, prevScan?.snapshot);
  const completedAt = new Date().toISOString();
  const durationMs = Math.max(1, Date.now() - startedMs);

  const scanId = generateId('scn');
  let findingsCreated = 0;
  let findingsResolved = 0;

  if (engineOut.status === 'failed') {
    const failedScan: ScanResult = {
      id: scanId,
      agencyId: params.agencyId,
      websiteId: website.id,
      trigger: params.trigger,
      status: 'failed',
      startedAt,
      completedAt,
      durationMs,
      errorMessage: engineOut.errorMessage || 'Scan failed.',
      posture: 'Failed',
      categories: [],
      changesDetected: [],
      findingsCreated: 0,
      findingsResolved: 0,
    };
    state.scans.unshift(failedScan);
    website.posture = 'Failed';
    website.lastScanAt = completedAt;
    website.nextScanAt = computeNextScanAt(website.frequency);
    website.lastScanId = scanId;
    website.updatedAt = completedAt;

    pushNotification(params.agencyId, website, {
      type: 'scan_failed',
      title: `Monitoring scan failed for ${website.name}`,
      message: engineOut.errorMessage || 'Unable to reach target website.',
      emailQueued: false,
    });

    if (params.actorUserId) {
      addAuditLog(state, {
        agencyId: params.agencyId,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
        action: 'scan.failed',
        target: website.url,
        details: engineOut.errorMessage || 'Scan failed',
      });
    }

    await saveState();
    return { scan: failedScan, website };
  }

  // Reconcile findings for this website
  const siteFindings = state.findings.filter(
    (f) => f.websiteId === website.id && f.agencyId === params.agencyId
  );
  const detectedByKey = new Map(engineOut.findings.map((d) => [d.ruleKey, d]));

  for (const draft of engineOut.findings) {
    const existing = siteFindings.find(
      (f) => f.ruleKey === draft.ruleKey && f.status !== 'Resolved'
    );
    if (existing) {
      existing.lastSeenAt = completedAt;
      existing.evidence = draft.evidence;
      existing.whatDetected = draft.whatDetected;
      existing.remediation = draft.remediation;
      existing.detectionMethod = draft.detectionMethod;
      if (params.assessmentRequestId) existing.assessmentRequestId = params.assessmentRequestId;
      if (params.trigger === 'recheck') {
        existing.history.unshift({
          id: generateId('fh'),
          timestamp: completedAt,
          action: 'rechecked',
          actorName: params.actorName,
          note: 'Rechecked target website; issue remains observable.',
        });
      }
    } else {
      const created: Finding = {
        id: generateId('fnd'),
        agencyId: params.agencyId,
        websiteId: website.id,
        websiteName: website.name,
        websiteUrl: website.url,
        ruleKey: draft.ruleKey,
        category: draft.category,
        title: draft.title,
        severity: draft.severity,
        status: 'Open',
        confidence: draft.confidence,
        affectedResource: draft.affectedResource,
        detectionMethod: draft.detectionMethod,
        assessmentRequestId: params.assessmentRequestId,
        whatDetected: draft.whatDetected,
        whyMatters: draft.whyMatters,
        evidence: draft.evidence,
        remediation: draft.remediation,
        detectedAt: completedAt,
        lastSeenAt: completedAt,
        history: [
          {
            id: generateId('fh'),
            timestamp: completedAt,
            action: 'detected',
            actorName: 'TEKORA Engine',
            note: `Detected during ${params.trigger} scan (${scanId}).`,
          },
        ],
      };
      state.findings.unshift(created);
      findingsCreated++;

      if (created.severity === 'Critical') {
        pushNotification(params.agencyId, website, {
          type: 'critical_finding',
          findingId: created.id,
          title: created.title,
          message: `${website.name}: ${created.whatDetected}`,
          emailQueued: false,
        });
      } else if (created.severity === 'High') {
        pushNotification(params.agencyId, website, {
          type: 'high_finding',
          findingId: created.id,
          title: created.title,
          message: `${website.name}: ${created.whatDetected}`,
          emailQueued: false,
        });
      } else if (created.ruleKey.startsWith('tls_expiring')) {
        pushNotification(params.agencyId, website, {
          type: 'tls_expiry',
          findingId: created.id,
          title: created.title,
          message: `${website.name}: ${created.evidence}`,
          emailQueued: false,
        });
      }
    }
  }

  // Auto-resolve findings no longer observed
  const shouldAutoResolve =
    agency?.securityPreferences.autoResolveFixedFindings !== false || params.trigger === 'recheck';
  if (shouldAutoResolve) {
    for (const existing of siteFindings) {
      if (existing.status !== 'Resolved' && !detectedByKey.has(existing.ruleKey)) {
        existing.status = 'Resolved';
        existing.resolvedAt = completedAt;
        existing.history.unshift({
          id: generateId('fh'),
          timestamp: completedAt,
          action: 'resolved',
          actorName: params.trigger === 'recheck' ? params.actorName : 'TEKORA Engine',
          note: `Verified resolved in ${params.trigger} scan (${scanId}).`,
        });
        findingsResolved++;
      }
    }
  }

  // Notify on meaningful config changes after baseline
  const realChanges = engineOut.changesDetected.filter(
    (c) =>
      !c.startsWith('Initial baseline') &&
      !c.startsWith('No observable security configuration changes')
  );
  if (realChanges.length > 0) {
    pushNotification(params.agencyId, website, {
      type: 'config_change',
      title: `Configuration change detected on ${website.name}`,
      message: realChanges.slice(0, 2).join(' '),
      emailQueued: false,
    });
  }

  const scanRecord: ScanResult = {
    id: scanId,
    agencyId: params.agencyId,
    websiteId: website.id,
    trigger: params.trigger,
    status: 'completed',
    startedAt,
    completedAt,
    durationMs,
    posture: engineOut.posture,
    httpStatusCode: engineOut.httpStatusCode,
    resolvedIp: engineOut.resolvedIp,
    categories: engineOut.categories,
    changesDetected: engineOut.changesDetected,
    snapshot: engineOut.snapshot,
    findingsCreated,
    findingsResolved,
  };
  state.scans.unshift(scanRecord);
  if (state.scans.length > 1500) {
    state.scans = state.scans.slice(0, 1500);
  }

  // Recompute open counters from current non-resolved findings
  const activeSiteFindings = state.findings.filter(
    (f) => f.websiteId === website.id && f.agencyId === params.agencyId && f.status !== 'Resolved'
  );
  const criticalCount = activeSiteFindings.filter((f) => f.severity === 'Critical').length;
  const highCount = activeSiteFindings.filter((f) => f.severity === 'High').length;
  const warningCount = activeSiteFindings.filter(
    (f) => f.severity === 'Medium' || f.severity === 'Low'
  ).length;
  const passedCount = engineOut.categories.reduce((acc, cat) => acc + cat.passedCount, 0);

  website.posture =
    criticalCount > 0 || highCount > 0
      ? 'Critical'
      : warningCount > 0
      ? 'Warning'
      : 'Healthy';
  website.lastScanAt = completedAt;
  website.nextScanAt = computeNextScanAt(website.frequency);
  website.lastScanId = scanId;
  website.criticalCount = criticalCount;
  website.highCount = highCount;
  website.warningCount = warningCount;
  website.passedCount = passedCount;
  website.updatedAt = completedAt;

  if (params.actorUserId) {
    addAuditLog(state, {
      agencyId: params.agencyId,
      actorUserId: params.actorUserId,
      actorName: params.actorName,
      action: `scan.${params.trigger}`,
      target: website.url,
      details: `Completed (${website.posture}; ${findingsCreated} new, ${findingsResolved} resolved)`,
    });
  }

  await saveState();
  return { scan: scanRecord, website };
}
