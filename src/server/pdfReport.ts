import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { jsPDF } from 'jspdf';
import {
  AssessmentRequest,
  CategoryAssessment,
  CheckItemStatus,
  Finding,
  ScanResult,
  SecurityReport,
  Severity,
} from '../shared/types.ts';
import { getPlainThreatGuidance } from '../shared/plainThreatGuidance.ts';

export const REPORT_TEMPLATE_VERSION = 'v2-plain-guidance';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const REPORTS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'tekora-reports')
  : path.join(DATA_DIR, 'reports');
const LOGO_PATH = path.resolve(process.cwd(), 'public/assets/aistudio/LOGO2_d3267090.png');

function ensureReportsDir() {
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }
}

export function resolveSafePdfPath(fileName: string): string {
  if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    throw new Error('Invalid PDF file identifier.');
  }
  if (!/^[a-zA-Z0-9_.-]+\.pdf$/.test(fileName)) {
    throw new Error('Invalid PDF file identifier.');
  }
  ensureReportsDir();
  const resolved = path.resolve(REPORTS_DIR, fileName);
  if (!resolved.startsWith(REPORTS_DIR + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  return resolved;
}

export function reportPdfExists(fileName?: string): boolean {
  if (!fileName) return false;
  try {
    const p = resolveSafePdfPath(fileName);
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

export function saveReportPdfToDisk(reportId: string, pdfBuffer: Buffer): string {
  const safeId = reportId.replace(/[^a-zA-Z0-9_-]/g, '');
  const fileName = `${safeId}.pdf`;
  try {
    const targetPath = resolveSafePdfPath(fileName);
    const tmpPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, pdfBuffer);
    fs.renameSync(tmpPath, targetPath);
    return fileName;
  } catch (err) {
    console.warn('Unable to cache PDF report to disk, serving directly from memory:', (err as Error)?.message);
    return '';
  }
}

export function readReportPdfFromDisk(fileName: string): Buffer {
  const targetPath = resolveSafePdfPath(fileName);
  return fs.readFileSync(targetPath);
}

export function computeReportFingerprint(params: {
  scanId: string;
  posture: string;
  findings: Finding[];
  executiveSummary?: string;
  scopeNotes?: string;
  requestStatus?: string;
}): string {
  const canonical = {
    templateVersion: REPORT_TEMPLATE_VERSION,
    scanId: params.scanId,
    posture: params.posture,
    requestStatus: params.requestStatus || '',
    executiveSummary: (params.executiveSummary || '').trim(),
    scopeNotes: (params.scopeNotes || '').trim(),
    findings: params.findings
      .map((f) => `${f.id}:${f.severity}:${f.status}:${f.lastSeenAt}:${f.title}`)
      .sort(),
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 24);
}

const SEVERITY_ORDER: Record<Severity, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
  Informational: 4,
};

function priorityForSeverity(sev: Severity): string {
  switch (sev) {
    case 'Critical':
      return 'P1 — Immediate (24–48 hours)';
    case 'High':
      return 'P2 — High Priority (Within 7 days)';
    case 'Medium':
      return 'P3 — Medium Priority (Within 30 days)';
    case 'Low':
      return 'P4 — Low Priority / Hardening';
    default:
      return 'Informational — Review & Track';
  }
}

function potentialImpactForFinding(f: Finding): string {
  switch (f.category) {
    case 'https_tls':
      return 'Visitors may experience browser security warnings, unencrypted traffic interception risks, or service disruption if the certificate fails or expires.';
    case 'security_headers':
      return 'Weak or missing HTTP response headers increase exposure to clickjacking, MIME-sniffing attacks, cross-site scripting (XSS), and unintended data leakage.';
    case 'dns_config':
      return 'Without properly configured email and certificate authority DNS policies, attackers may spoof domain emails for phishing or request unauthorized certificates.';
    case 'public_exposure':
      return 'Publicly reachable configuration files, version-control metadata, directory indexes, or source maps can reveal secrets, credentials, or internal architecture to attackers.';
    case 'cookie_security':
      return 'Cookies lacking Secure, HttpOnly, or SameSite attributes are more vulnerable to script-based session theft, interception on non-HTTPS paths, or cross-site request forgery.';
    default:
      return f.whyMatters;
  }
}

function statusLabel(status: CheckItemStatus): string {
  switch (status) {
    case 'pass':
      return 'Passed';
    case 'fail':
      return 'Failed';
    case 'warning':
      return 'Warning';
    case 'inconclusive':
      return 'Incomplete';
    case 'not_applicable':
      return 'Not Applicable';
    default:
      return 'Info';
  }
}

function statusColor(status: CheckItemStatus): [number, number, number] {
  switch (status) {
    case 'pass':
      return [38, 155, 105];
    case 'fail':
      return [217, 75, 75];
    case 'warning':
      return [198, 131, 30];
    case 'inconclusive':
      return [155, 102, 21];
    default:
      return [110, 115, 125];
  }
}

function severityColor(sev: Severity): [number, number, number] {
  switch (sev) {
    case 'Critical':
      return [217, 75, 75];
    case 'High':
      return [221, 100, 18];
    case 'Medium':
      return [198, 131, 30];
    case 'Low':
      return [85, 85, 85];
    default:
      return [115, 120, 130];
  }
}

function plainText(val: unknown): string {
  if (val === null || val === undefined) return '';
  // Strip characters outside WinAnsi basic Latin-1 printable range that jsPDF default fonts cannot render cleanly
  return String(val)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, ' ');
}

export function buildAvailabilityAndTlsSummaries(scan?: ScanResult | null): {
  availabilitySummary: string;
  tlsSummary: string;
} {
  if (!scan) {
    return {
      availabilitySummary: 'Availability status recorded during assessment window.',
      tlsSummary: 'TLS metadata captured from latest completed inspection.',
    };
  }
  const snap = scan.snapshot;
  const httpsUsed = snap?.finalUrl?.startsWith('https://');
  const availabilitySummary = `Target responded with HTTP ${
    scan.httpStatusCode ?? snap?.statusCode ?? 'N/A'
  } (${scan.durationMs}ms inspection duration). Final URL observed: ${
    snap?.finalUrl || 'N/A'
  } (${httpsUsed ? 'HTTPS active' : 'HTTPS not enforced on final response'}).`;

  let tlsSummary = 'Plaintext HTTP target; TLS certificate validation not applicable.';
  if (httpsUsed) {
    if (snap?.tlsProtocol) {
      tlsSummary = `${snap.tlsProtocol} active · Trust: ${
        snap.tlsAuthorized ? 'Trusted CA chain' : 'Untrusted/Warning'
      } · Issuer: ${snap.tlsIssuer || 'Unknown'}${
        typeof snap.tlsDaysRemaining === 'number'
          ? ` · ${snap.tlsDaysRemaining} day(s) remaining`
          : ''
      }.`;
    } else {
      tlsSummary = 'HTTPS response observed; detailed certificate inspection incomplete.';
    }
  }
  return { availabilitySummary, tlsSummary };
}

export function generateSecurityAssessmentPdfBuffer(params: {
  report: SecurityReport;
  request?: AssessmentRequest | null;
  latestScan?: ScanResult | null;
}): Buffer {
  const { report, request, latestScan } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth(); // 595.28
  const pageHeight = doc.internal.pageSize.getHeight(); // 841.89
  const margin = 46;
  const maxWidth = pageWidth - margin * 2;
  const headerTop = 58;
  const footerBottom = pageHeight - 46;
  let y = headerTop;

  const ensureSpace = (needed: number) => {
    if (y + needed > footerBottom) {
      doc.addPage();
      y = headerTop;
    }
  };

  const drawSectionHeading = (numLabel: string, title: string) => {
    ensureSpace(46);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(244, 123, 32);
    doc.text(plainText(numLabel), margin, y);
    y += 15;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(17, 18, 21);
    doc.text(plainText(title), margin, y);
    y += 8;
    doc.setDrawColor(234, 234, 234);
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;
  };

  const drawParagraph = (text: string, fontSize = 9.5, color: [number, number, number] = [65, 68, 75]) => {
    const lines = doc.splitTextToSize(plainText(text), maxWidth);
    const lineHeight = fontSize * 1.42;
    for (const line of lines) {
      ensureSpace(lineHeight + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(color[0], color[1], color[2]);
      doc.text(line, margin, y);
      y += lineHeight;
    }
    y += 6;
  };

  // ==================== A. COVER PAGE ====================
  // Dark architectural header hero block
  doc.setFillColor(17, 18, 21);
  doc.rect(0, 0, pageWidth, 270, 'F');
  doc.setFillColor(244, 123, 32);
  doc.rect(0, 0, pageWidth, 8, 'F');

  // Logo emblem (PNG if available, crisp vector mark fallback)
  let logoEmbedded = false;
  if (fs.existsSync(LOGO_PATH)) {
    try {
      const b64 = fs.readFileSync(LOGO_PATH).toString('base64');
      doc.setFillColor(244, 123, 32);
      doc.roundedRect(margin, 44, 34, 34, 6, 6, 'F');
      doc.addImage(`data:image/png;base64,${b64}`, 'PNG', margin + 2, 46, 30, 30, 'tekora-logo', 'FAST');
      logoEmbedded = true;
    } catch {
      logoEmbedded = false;
    }
  }
  if (!logoEmbedded) {
    doc.setFillColor(244, 123, 32);
    doc.roundedRect(margin, 44, 34, 34, 6, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.text('T', margin + 12, 67);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('TEKORA', margin + 46, 63);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(244, 123, 32);
  doc.text('Stay aware. Stay protected.', margin + 46, 78);

  // Confidentiality pill
  doc.setFillColor(34, 37, 44);
  doc.setDrawColor(244, 123, 32);
  doc.roundedRect(pageWidth - margin - 178, 48, 178, 22, 4, 4, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(244, 123, 32);
  doc.text('CONFIDENTIAL CLIENT REPORT', pageWidth - margin - 89, 62, { align: 'center' });

  // Cover main title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(255, 255, 255);
  doc.text('Website Security Assessment', margin, 152);
  doc.text('& Posture Report', margin, 182);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(180, 185, 194);
  doc.text(
    plainText(`Prepared exclusively for ${report.websiteName}`),
    margin,
    216
  );

  // Target & Report Metadata Card on Cover Page
  const cardTop = 310;
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(234, 234, 234);
  doc.roundedRect(margin, cardTop, maxWidth, 278, 8, 8, 'FD');

  const coverRows: [string, string][] = [
    ['Client / Company', report.websiteName],
    ['Target Website URL', report.websiteUrl],
    [
      'Client Contact',
      [report.clientName, report.businessType].filter(Boolean).join(' · ') || 'Authorized Owner',
    ],
    [
      'Contact Details',
      [report.contactEmail, report.contactPhone].filter(Boolean).join(' · ') || 'On file',
    ],
    [
      'Assessment Date',
      new Date(latestScan?.completedAt || report.periodEnd).toLocaleString(),
    ],
    ['Report Generated', new Date(report.createdAt).toLocaleString()],
    [
      'Report Identifier',
      `${report.id}${report.assessmentRef ? ` (Ref: ${report.assessmentRef})` : ''} · Version v${
        report.version ?? 1
      }`,
    ],
    ['Overall Posture', report.posture],
  ];

  let cy = cardTop + 28;
  for (let i = 0; i < coverRows.length; i++) {
    const [label, val] = coverRows[i];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(115, 120, 128);
    doc.text(plainText(label.toUpperCase()), margin + 20, cy);

    doc.setFont('helvetica', i === coverRows.length - 1 ? 'bold' : 'normal');
    doc.setFontSize(10);
    if (i === coverRows.length - 1) {
      if (report.posture === 'Healthy') doc.setTextColor(38, 155, 105);
      else if (report.posture === 'Critical') doc.setTextColor(217, 75, 75);
      else doc.setTextColor(221, 100, 18);
    } else {
      doc.setTextColor(32, 33, 36);
    }
    const valLines = doc.splitTextToSize(plainText(val), maxWidth - 190);
    doc.text(valLines[0] || '', margin + 170, cy);
    if (i < coverRows.length - 1) {
      doc.setDrawColor(238, 238, 236);
      doc.line(margin + 20, cy + 11, pageWidth - margin - 20, cy + 11);
    }
    cy += 31;
  }

  // Cover page confidentiality & scope notice box
  doc.setFillColor(255, 244, 233);
  doc.setDrawColor(244, 123, 32);
  doc.roundedRect(margin, 622, maxWidth, 92, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 18, 21);
  doc.text('CONFIDENTIALITY & AUTHORIZATION NOTICE', margin + 16, 644);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(65, 68, 75);
  const noticeLines = doc.splitTextToSize(
    plainText(
      `This report contains technical security observations recorded solely against ${report.websiteUrl} under verified owner authorization. Distribution should be restricted to authorized personnel responsible for remediation and governance.`
    ),
    maxWidth - 32
  );
  doc.text(noticeLines, margin + 16, 662);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(119, 119, 119);
  doc.text(
    plainText(`${report.brandName || 'TEKORA Security Assessment & Monitoring (Ethiopia)'}`),
    margin,
    pageHeight - 40
  );
  doc.text('CONFIDENTIAL', pageWidth - margin, pageHeight - 40, { align: 'right' });

  // ==================== B. EXECUTIVE SUMMARY ====================
  doc.addPage();
  y = headerTop;
  drawSectionHeading('SECTION 01', 'Executive Summary');

  const execText =
    report.executiveSummary ||
    `TEKORA conducted an authorized passive external security assessment of ${report.websiteName} (${report.websiteUrl}). Based on live external inspection of HTTPS transport, TLS certificate configuration, HTTP security headers, DNS security policies, publicly exposed resources, and cookie flags, the observed security posture is classified as ${report.posture}.`;
  drawParagraph(execText, 10, [32, 33, 36]);

  // Availability & HTTPS / TLS status box
  const derivedSummaries = buildAvailabilityAndTlsSummaries(latestScan);
  const availText = report.availabilitySummary || derivedSummaries.availabilitySummary;
  const tlsText = report.tlsSummary || derivedSummaries.tlsSummary;

  const availLines = doc.splitTextToSize(plainText(availText), maxWidth - 28);
  const tlsLines = doc.splitTextToSize(plainText(tlsText), maxWidth - 28);
  const statusBoxH = 44 + (availLines.length + tlsLines.length) * 13;
  ensureSpace(statusBoxH + 14);

  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(234, 234, 234);
  doc.roundedRect(margin, y, maxWidth, statusBoxH, 6, 6, 'FD');
  let sy = y + 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(32, 33, 36);
  doc.text('Website Availability & HTTPS Status:', margin + 14, sy);
  sy += 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 74, 82);
  doc.text(availLines, margin + 14, sy);
  sy += availLines.length * 13 + 6;

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(32, 33, 36);
  doc.text('TLS Certificate Status:', margin + 14, sy);
  sy += 13;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(70, 74, 82);
  doc.text(tlsLines, margin + 14, sy);
  y += statusBoxH + 18;

  // Finding Counts Table
  ensureSpace(95);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(32, 33, 36);
  doc.text('Active Findings by Severity', margin, y);
  y += 10;

  const sevCols: { label: string; count: number; color: [number, number, number] }[] = [
    { label: 'POSTURE', count: -1, color: report.posture === 'Healthy' ? [38, 155, 105] : report.posture === 'Critical' ? [217, 75, 75] : [221, 100, 18] },
    { label: 'CRITICAL', count: report.summary.critical, color: [217, 75, 75] },
    { label: 'HIGH', count: report.summary.high, color: [221, 100, 18] },
    { label: 'MEDIUM', count: report.summary.medium, color: [198, 131, 30] },
    { label: 'LOW', count: report.summary.low, color: [85, 85, 85] },
    { label: 'INFO', count: report.summary.informational, color: [115, 120, 130] },
  ];
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(225, 225, 225);
  doc.roundedRect(margin, y, maxWidth, 54, 6, 6, 'FD');
  const sw = maxWidth / sevCols.length;
  sevCols.forEach((c, idx) => {
    const cx = margin + sw * idx;
    if (idx > 0) {
      doc.setDrawColor(235, 235, 235);
      doc.line(cx, y, cx, y + 54);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(119, 119, 119);
    doc.text(c.label, cx + 10, y + 18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(c.count === -1 ? 11.5 : 14);
    doc.setTextColor(c.color[0], c.color[1], c.color[2]);
    doc.text(c.count === -1 ? plainText(report.posture) : String(c.count), cx + 10, y + 40);
  });
  y += 72;

  // Check Outcomes Summary Table
  const breakdown = report.checkBreakdown || {
    passed: 0,
    failed: 0,
    inconclusive: 0,
    notApplicable: 0,
  };
  ensureSpace(90);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(32, 33, 36);
  doc.text('Security Check Outcomes Summary', margin, y);
  y += 10;

  const chkCols: { label: string; count: number; color: [number, number, number] }[] = [
    { label: 'PASSED CHECKS', count: breakdown.passed, color: [38, 155, 105] },
    { label: 'FAILED / WARNING', count: breakdown.failed, color: [217, 75, 75] },
    { label: 'INCOMPLETE (NOT FAILED)', count: breakdown.inconclusive, color: [155, 102, 21] },
    { label: 'NOT APPLICABLE', count: breakdown.notApplicable, color: [110, 115, 125] },
  ];
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(225, 225, 225);
  doc.roundedRect(margin, y, maxWidth, 54, 6, 6, 'FD');
  const cw = maxWidth / chkCols.length;
  chkCols.forEach((c, idx) => {
    const cx = margin + cw * idx;
    if (idx > 0) {
      doc.setDrawColor(235, 235, 235);
      doc.line(cx, y, cx, y + 54);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(115, 120, 128);
    doc.text(c.label, cx + 10, y + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(c.color[0], c.color[1], c.color[2]);
    doc.text(String(c.count), cx + 10, y + 40);
  });
  y += 70;

  // Plain-English Summary Explanation
  const activeFindings = report.findingsSnapshot
    .filter((f) => f.status !== 'Resolved')
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const plainExplanation =
    activeFindings.length === 0
      ? `In simple words: Everything checked from the outside on ${report.websiteUrl} looks healthy right now—there are no active security warnings you need to act on. ${
          breakdown.inconclusive > 0
            ? `Note that ${breakdown.inconclusive} check(s) could not finish cleanly during the visit and were kept separate from failed checks. `
            : ''
        }Keep your website hosting and certificates up to date, and remember that outside checks do not inspect password-protected admin pages or internal databases.`
      : `In simple words: We found ${activeFindings.length} security issue(s) worth fixing (${report.summary.critical} critical, ${report.summary.high} high, ${report.summary.medium} medium, ${report.summary.low} low). You do not need technical skills to read this report—below is a clear list of what each issue means in everyday terms and who to ask to fix it first.`;
  drawParagraph(plainExplanation, 9.5, [60, 64, 70]);

  if (activeFindings.length > 0) {
    ensureSpace(88);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 18, 21);
    doc.text('Plain-Language Threat & Action Guide (Start Here)', margin, y);
    y += 12;

    activeFindings.forEach((f, idx) => {
      const guidance = getPlainThreatGuidance(f);
      const sevCol = severityColor(f.severity);
      const headerLabel = `Item ${idx + 1} (${f.severity}) - ${guidance.plainTitle}`;
      const headerLines = doc.splitTextToSize(plainText(headerLabel), maxWidth - 28);
      const meanLines = doc.splitTextToSize(
        plainText(`What this means: ${guidance.whatItMeans}`),
        maxWidth - 28
      );
      const actionLines = doc.splitTextToSize(
        plainText(`What to do: ${guidance.whatToDo}`),
        maxWidth - 28
      );
      const metaLine = `Who handles this: ${guidance.whoShouldHelp}  |  Timing: ${guidance.urgencyPlain}`;
      const metaLines = doc.splitTextToSize(plainText(metaLine), maxWidth - 28);

      const boxH =
        18 +
        headerLines.length * 12 +
        meanLines.length * 11.2 +
        actionLines.length * 11.2 +
        metaLines.length * 11 +
        16;

      ensureSpace(boxH + 10);
      doc.setFillColor(255, 250, 245);
      doc.setDrawColor(244, 196, 156);
      doc.roundedRect(margin, y, maxWidth, boxH, 5, 5, 'FD');

      doc.setFillColor(sevCol[0], sevCol[1], sevCol[2]);
      doc.rect(margin, y, 4, boxH, 'F');

      let gy = y + 15;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(17, 18, 21);
      doc.text(headerLines, margin + 12, gy);
      gy += headerLines.length * 12 + 3;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(70, 74, 82);
      doc.text(meanLines, margin + 12, gy);
      gy += meanLines.length * 11.2 + 3;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(32, 33, 36);
      doc.text(actionLines, margin + 12, gy);
      gy += actionLines.length * 11.2 + 3;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(180, 88, 16);
      doc.text(metaLines, margin + 12, gy);

      y += boxH + 8;
    });
    y += 8;
  }

  // ==================== C. ASSESSMENT RESULTS ====================
  drawSectionHeading('SECTION 02', 'Assessment Results by Security Category');

  if (report.scopeNotes) {
    drawParagraph(`Authorized Scope: ${report.scopeNotes}`, 9, [85, 88, 95]);
  }

  const categories: CategoryAssessment[] =
    report.categoriesSnapshot && report.categoriesSnapshot.length > 0
      ? report.categoriesSnapshot
      : latestScan?.categories || [];

  if (categories.length === 0) {
    drawParagraph(
      'Category-level check details were not archived in this historical snapshot. Refer to the Detailed Findings and Scan History sections below.',
      9.5
    );
  } else {
    for (const cat of categories) {
      ensureSpace(88);
      // Category subheader bar
      doc.setFillColor(17, 18, 21);
      doc.roundedRect(margin, y, maxWidth, 24, 4, 4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(255, 255, 255);
      doc.text(plainText(cat.title), margin + 10, y + 15);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(244, 123, 32);
      const catCounts = `${cat.passedCount} passed | ${cat.issueCount} issue(s)${
        cat.inconclusiveCount ? ` | ${cat.inconclusiveCount} incomplete` : ''
      }${cat.notApplicableCount ? ` | ${cat.notApplicableCount} n/a` : ''}`;
      doc.text(catCounts, pageWidth - margin - 10, y + 15, { align: 'right' });
      y += 30;

      // Table column widths: Check (140), Outcome (82), Observation (remaining)
      const col1 = 145;
      const col2 = 82;
      const col3 = maxWidth - col1 - col2;

      // Table header row
      doc.setFillColor(245, 245, 243);
      doc.setDrawColor(230, 230, 228);
      doc.rect(margin, y, maxWidth, 18, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(100, 105, 112);
      doc.text('CHECK PERFORMED', margin + 6, y + 12);
      doc.text('OUTCOME', margin + col1 + 6, y + 12);
      doc.text('OBSERVATION & METHOD', margin + col1 + col2 + 6, y + 12);
      y += 18;

      for (const item of cat.items) {
        const obsText = item.detectionMethod
          ? `${item.summary} (${item.detectionMethod})`
          : item.summary;
        const labelLines = doc.splitTextToSize(plainText(item.label), col1 - 12);
        const obsLines = doc.splitTextToSize(plainText(obsText), col3 - 12);
        const rowLines = Math.max(labelLines.length, obsLines.length, 1);
        const rowH = Math.max(22, rowLines * 11.5 + 10);

        ensureSpace(rowH + 6);
        doc.setDrawColor(235, 235, 233);
        doc.setFillColor(255, 255, 255);
        doc.rect(margin, y, maxWidth, rowH, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(32, 33, 36);
        doc.text(labelLines, margin + 6, y + 13);

        const stColor = statusColor(item.status);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(stColor[0], stColor[1], stColor[2]);
        doc.text(statusLabel(item.status), margin + col1 + 6, y + 13);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(70, 74, 82);
        doc.text(obsLines, margin + col1 + col2 + 6, y + 13);

        y += rowH;
      }
      y += 14;
    }
  }

  // ==================== D. DETAILED FINDINGS ====================
  drawSectionHeading('SECTION 03', `Detailed Findings (${report.findingsSnapshot.length})`);

  const sortedFindings = [...report.findingsSnapshot].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );

  const findingNumbers = new Map<string, string>();
  sortedFindings.forEach((f, idx) => {
    findingNumbers.set(f.id, `F-${String(idx + 1).padStart(2, '0')}`);
  });

  if (sortedFindings.length === 0) {
    drawParagraph(
      'No passive security findings were recorded for this target during the completed inspection. Please note that absence of external passive findings does not certify complete security across authenticated application workflows or backend systems.',
      9.5
    );
  } else {
    for (const f of sortedFindings) {
      const fNum = findingNumbers.get(f.id)!;
      const sevCol = severityColor(f.severity);
      const priority = priorityForSeverity(f.severity);
      const impactText = potentialImpactForFinding(f);
      const guidance = getPlainThreatGuidance(f);

      ensureSpace(140);

      // Finding header strip
      doc.setFillColor(250, 250, 249);
      doc.setDrawColor(230, 230, 228);
      const titleLines = doc.splitTextToSize(plainText(`${fNum}: ${f.title}`), maxWidth - 150);
      const headH = Math.max(32, titleLines.length * 13 + 16);
      doc.roundedRect(margin, y, maxWidth, headH, 5, 5, 'FD');

      // Left severity accent bar
      doc.setFillColor(sevCol[0], sevCol[1], sevCol[2]);
      doc.rect(margin, y, 4, headH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(17, 18, 21);
      doc.text(titleLines, margin + 12, y + 16);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(sevCol[0], sevCol[1], sevCol[2]);
      doc.text(`${f.severity.toUpperCase()} · ${f.status.toUpperCase()}`, pageWidth - margin - 10, y + 16, {
        align: 'right',
      });
      y += headH + 8;

      const detailPairs: [string, string, boolean?][] = [
        ['In Simple Terms (What This Means)', guidance.whatItMeans, false],
        [
          'What You Should Do',
          `${guidance.whatToDo} (Ask: ${guidance.whoShouldHelp} · Timing: ${guidance.urgencyPlain})`,
          false,
        ],
        ['Affected Endpoint', f.affectedResource, false],
        ['Remediation Priority', priority, false],
        ['What Was Discovered (Technical Summary)', f.whatDetected, false],
        [
          'Technical Evidence',
          `${f.evidence}${f.detectionMethod ? `\nDetection Method: ${f.detectionMethod}` : ''}\nObserved: ${new Date(
            f.detectedAt
          ).toLocaleString()}`,
          true,
        ],
        ['Potential Impact', impactText, false],
        ['Technical Fix for Your Developer', f.remediation, false],
      ];

      for (const [k, v, isCode] of detailPairs) {
        const lines = doc.splitTextToSize(plainText(v), maxWidth - 18);
        const lineH = isCode ? 11.5 : 12.2;
        const needed = lines.length * lineH + (isCode ? 28 : 22);
        ensureSpace(needed);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(32, 33, 36);
        doc.text(plainText(k), margin + 8, y);
        y += 12;

        if (isCode) {
          const boxH = lines.length * lineH + 12;
          doc.setFillColor(24, 26, 32);
          doc.roundedRect(margin + 8, y - 8, maxWidth - 16, boxH, 4, 4, 'F');
          doc.setFont('courier', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(229, 231, 235);
          doc.text(lines, margin + 14, y + 3);
          y += boxH + 4;
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.8);
          doc.setTextColor(65, 68, 75);
          doc.text(lines, margin + 8, y);
          y += lines.length * lineH + 5;
        }
      }

      y += 8;
      doc.setDrawColor(238, 238, 236);
      doc.line(margin, y, pageWidth - margin, y);
      y += 14;
    }
  }

  // ==================== E. RECOMMENDATIONS ====================
  drawSectionHeading('SECTION 04', 'Prioritized Recommendations & Action Plan');

  if (activeFindings.length === 0) {
    drawParagraph(
      'Because no active passive findings are currently open, your prioritized action plan focuses on operational hygiene: maintain automated TLS renewal checks, verify HTTP security headers after hosting or CDN changes, and schedule periodic deeper testing for authenticated workflows.',
      9.5
    );
  } else {
    drawParagraph(
      'The action table below puts every open issue in order from most urgent to routine cleanup, showing both plain-language steps anyone can follow and the technical instruction to pass to your developer or hosting team:',
      9.5
    );

    const pCol1 = 115;
    const pCol2 = 58;
    const pCol3 = maxWidth - pCol1 - pCol2;

    ensureSpace(36);
    doc.setFillColor(17, 18, 21);
    doc.rect(margin, y, maxWidth, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(255, 255, 255);
    doc.text('PRIORITY', margin + 6, y + 13);
    doc.text('ITEM', margin + pCol1 + 6, y + 13);
    doc.text('WHAT TO DO (PLAIN LANGUAGE + DEVELOPER FIX)', margin + pCol1 + pCol2 + 6, y + 13);
    y += 20;

    for (const f of activeFindings) {
      const fNum = findingNumbers.get(f.id) || 'F-01';
      const guidance = getPlainThreatGuidance(f);
      const prio = `${priorityForSeverity(f.severity)}\n(${guidance.urgencyPlain})`;
      const actionCombined = `${guidance.whatToDo}\nAsk: ${guidance.whoShouldHelp}\nDeveloper fix: ${f.remediation}`;
      const prioLines = doc.splitTextToSize(plainText(prio), pCol1 - 12);
      const fixLines = doc.splitTextToSize(plainText(actionCombined), pCol3 - 12);
      const rowH = Math.max(28, Math.max(prioLines.length, fixLines.length) * 11.5 + 12);

      ensureSpace(rowH + 6);
      doc.setDrawColor(232, 232, 230);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, y, maxWidth, rowH, 'FD');

      const sc = severityColor(f.severity);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(sc[0], sc[1], sc[2]);
      doc.text(prioLines, margin + 6, y + 13);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(32, 33, 36);
      doc.text(fNum, margin + pCol1 + 6, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(55, 58, 65);
      doc.text(fixLines, margin + pCol1 + pCol2 + 6, y + 13);

      y += rowH;
    }
    y += 16;
  }

  // ==================== F. CONCLUSION AND LIMITATIONS ====================
  drawSectionHeading('SECTION 05', 'Conclusion, Next Steps & Limitations');

  const topImprovements =
    activeFindings.length > 0
      ? activeFindings
          .slice(0, 3)
          .map((f) => `${findingNumbers.get(f.id)} (${f.title})`)
          .join('; ')
      : 'None required from current passive external checks';

  const conclusionText =
    activeFindings.length === 0
      ? `Overall Assessment Conclusion: ${report.websiteName} (${report.websiteUrl}) currently demonstrates a ${report.posture} external posture across passive checks. Recommended next steps include monitoring certificate renewals ahead of expiry, validating headers after future deployments, and scheduling authenticated application testing when appropriate.`
      : `Overall Assessment Conclusion: ${report.websiteName} (${report.websiteUrl}) recorded a ${report.posture} security posture with ${activeFindings.length} open observation(s). Priority improvements focus on: ${topImprovements}. Once remediated, request a recheck scan to verify fixes and issue an updated report version.`;

  drawParagraph(conclusionText, 9.5, [32, 33, 36]);

  if (report.scansSnapshot && report.scansSnapshot.length > 0) {
    ensureSpace(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(32, 33, 36);
    doc.text(`Assessment Scan Log (${report.scansSnapshot.length})`, margin, y);
    y += 14;
    for (const s of report.scansSnapshot.slice(0, 6)) {
      ensureSpace(16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(85, 88, 95);
      doc.text(
        plainText(
          `${new Date(s.startedAt).toLocaleString()} | Status: ${s.status} | Posture: ${
            s.posture
          } | HTTP ${s.httpStatusCode ?? 'N/A'} | ${s.durationMs}ms`
        ),
        margin + 6,
        y
      );
      y += 13;
    }
    y += 8;
  }

  ensureSpace(95);
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(225, 225, 225);
  const limText =
    report.limitations ||
    'Scope & Limitations: This report reflects strictly passive, non-intrusive external checks performed at the time of inspection (HTTPS transport, TLS trust and expiration, HTTP security headers, DNS records, publicly exposed files/directories, and cookie security flags). It does NOT include authenticated testing, source-code auditing, database security testing, social engineering, or intrusive exploitation. A passive external assessment does not guarantee that a website is completely secure and does not replace a full manual penetration test.';
  const limLines = doc.splitTextToSize(plainText(limText), maxWidth - 28);
  const methLines = doc.splitTextToSize(
    plainText(
      `Methodology: ${
        report.methodology ||
        'Non-destructive passive external assessment over validated public endpoints.'
      }`
    ),
    maxWidth - 28
  );
  const boxH = 38 + (limLines.length + methLines.length) * 11.5;
  ensureSpace(boxH + 10);
  doc.roundedRect(margin, y, maxWidth, boxH, 6, 6, 'FD');
  let ly = y + 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(32, 33, 36);
  doc.text('ASSESSMENT SCOPE & LIMITATIONS', margin + 14, ly);
  ly += 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(80, 84, 92);
  doc.text(methLines, margin + 14, ly);
  ly += methLines.length * 11.5 + 6;
  doc.text(limLines, margin + 14, ly);

  // ==================== RUNNING HEADERS & FOOTERS (PAGES 2..N) ====================
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    // Header
    doc.setFillColor(244, 123, 32);
    doc.rect(0, 0, pageWidth, 4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(32, 33, 36);
    doc.text('TEKORA · Security Assessment Report', margin, 26);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(119, 119, 119);
    doc.text(
      plainText(`${report.websiteName} (${report.id}${report.version ? ` · v${report.version}` : ''})`),
      pageWidth - margin,
      26,
      { align: 'right' }
    );
    doc.setDrawColor(234, 234, 234);
    doc.setLineWidth(0.5);
    doc.line(margin, 34, pageWidth - margin, 34);

    // Footer
    doc.line(margin, pageHeight - 34, pageWidth - margin, pageHeight - 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(119, 119, 119);
    doc.text('CONFIDENTIAL · Passive External Assessment', margin, pageHeight - 20);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 20, {
      align: 'right',
    });
  }

  return Buffer.from(doc.output('arraybuffer'));
}
