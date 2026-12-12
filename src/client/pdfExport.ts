import { jsPDF } from 'jspdf';
import { SecurityReport } from '../shared/types.ts';
import { getPlainThreatGuidance } from '../shared/plainThreatGuidance.ts';

export function exportSecurityReportPdf(report: SecurityReport) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 48;
    }
  };

  // Header accent bar
  doc.setFillColor(244, 123, 32);
  doc.rect(0, 0, pageWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(32, 33, 36);
  doc.text(report.brandName || 'TEKORA', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(119, 119, 119);
  doc.text('Website Security Assessment & Posture Report', pageWidth - margin, y, {
    align: 'right',
  });

  y += 18;
  doc.setDrawColor(234, 234, 234);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Customer & Website Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(32, 33, 36);
  doc.text(report.websiteName, margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(80, 80, 80);
  doc.text(`Target Website URL: ${report.websiteUrl}`, margin, y);
  y += 13;
  if (report.clientName) {
    doc.text(
      `Client Contact: ${report.clientName}${report.businessType ? ` (${report.businessType})` : ''}`,
      margin,
      y
    );
    y += 13;
  }
  if (report.contactEmail || report.contactPhone) {
    doc.text(
      `Contact Details: ${[report.contactEmail, report.contactPhone].filter(Boolean).join(' · ')}`,
      margin,
      y
    );
    y += 13;
  }
  doc.text(
    `Assessment Window: ${new Date(report.periodStart).toLocaleDateString()} – ${new Date(
      report.periodEnd
    ).toLocaleDateString()}`,
    margin,
    y
  );
  y += 13;
  doc.text(
    `Generated: ${new Date(report.createdAt).toLocaleString()} by ${report.createdBy} · Report ID: ${
      report.id
    }`,
    margin,
    y
  );
  y += 20;

  // Posture Summary Strip
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(234, 234, 234);
  doc.roundedRect(margin, y, maxWidth, 64, 6, 6, 'FD');

  const cols = [
    { label: 'Posture', value: report.posture },
    { label: 'Critical', value: String(report.summary.critical) },
    { label: 'High', value: String(report.summary.high) },
    { label: 'Med / Low', value: String(report.summary.medium + report.summary.low) },
    { label: 'Scans', value: String(report.summary.scansInPeriod) },
  ];
  const colW = maxWidth / cols.length;
  cols.forEach((col, i) => {
    const cx = margin + colW * i + 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(119, 119, 119);
    doc.text(col.label.toUpperCase(), cx, y + 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(32, 33, 36);
    doc.text(col.value, cx, y + 43);
  });
  y += 82;

  // Check Outcomes Breakdown (if available)
  if (report.checkBreakdown) {
    ensureSpace(54);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(32, 33, 36);
    doc.text('Check Outcomes Overview', margin, y);
    y += 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(70, 70, 70);
    doc.text(
      `Passed: ${report.checkBreakdown.passed}   |   Failed / Warning: ${report.checkBreakdown.failed}   |   Could Not Complete: ${report.checkBreakdown.inconclusive}   |   Not Applicable: ${report.checkBreakdown.notApplicable}`,
      margin,
      y
    );
    y += 22;
  }

  // Executive Summary
  if (report.executiveSummary) {
    const execLines = doc.splitTextToSize(report.executiveSummary, maxWidth);
    ensureSpace(execLines.length * 13 + 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(32, 33, 36);
    doc.text('Executive Summary', margin, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(60, 60, 60);
    doc.text(execLines, margin, y);
    y += execLines.length * 13 + 14;
  }

  // Scope & Methodology
  if (report.scopeNotes || report.methodology) {
    ensureSpace(60);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(32, 33, 36);
    doc.text('Scope & Methodology', margin, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(65, 65, 65);
    if (report.scopeNotes) {
      const scopeLines = doc.splitTextToSize(`Authorized Scope: ${report.scopeNotes}`, maxWidth);
      ensureSpace(scopeLines.length * 12 + 8);
      doc.text(scopeLines, margin, y);
      y += scopeLines.length * 12 + 8;
    }
    if (report.methodology) {
      const methLines = doc.splitTextToSize(`Methodology: ${report.methodology}`, maxWidth);
      ensureSpace(methLines.length * 12 + 12);
      doc.text(methLines, margin, y);
      y += methLines.length * 12 + 16;
    }
  }

  // Findings Section
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(32, 33, 36);
  doc.text(`Detailed Findings (${report.findingsSnapshot.length})`, margin, y);
  y += 16;

  if (report.findingsSnapshot.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(119, 119, 119);
    doc.text(
      'No passive security findings recorded for this website during the assessment period.',
      margin,
      y
    );
    y += 20;
  } else {
    for (const f of report.findingsSnapshot) {
      const guidance = getPlainThreatGuidance(f);
      ensureSpace(145);
      doc.setDrawColor(234, 234, 234);
      doc.line(margin, y, pageWidth - margin, y);
      y += 15;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(32, 33, 36);
      const titleLines = doc.splitTextToSize(
        `[${f.severity} · ${f.status}] ${f.title}`,
        maxWidth
      );
      doc.text(titleLines, margin, y);
      y += titleLines.length * 13 + 4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(70, 70, 70);

      const blocks = [
        `In Simple Terms: ${guidance.whatItMeans}`,
        `What You Should Do: ${guidance.whatToDo} (Best handled by: ${guidance.whoShouldHelp} · Timing: ${guidance.urgencyPlain})`,
        `Affected Resource: ${f.affectedResource}`,
        f.detectionMethod ? `Detection Method: ${f.detectionMethod}` : null,
        `Observed Timestamp: ${new Date(f.detectedAt).toLocaleString()}`,
        `Technical Details: ${f.whatDetected}`,
        `Evidence: ${f.evidence}`,
        `Technical Fix for Your Developer: ${f.remediation}`,
      ].filter(Boolean) as string[];

      for (const blk of blocks) {
        const lines = doc.splitTextToSize(blk, maxWidth);
        ensureSpace(lines.length * 12 + 5);
        doc.text(lines, margin, y);
        y += lines.length * 12 + 4;
      }
      y += 6;
    }
  }

  // Scan History
  ensureSpace(70);
  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(32, 33, 36);
  doc.text(`Assessment & Monitoring Scans (${report.scansSnapshot.length})`, margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  for (const s of report.scansSnapshot.slice(0, 12)) {
    ensureSpace(16);
    doc.setTextColor(55, 55, 55);
    const line = `${new Date(s.startedAt).toLocaleString()}  |  Status: ${s.status}  |  Posture: ${
      s.posture
    }  |  HTTP: ${s.httpStatusCode ?? 'N/A'}  |  ${s.durationMs}ms`;
    doc.text(line, margin, y);
    y += 14;
  }

  // Limitations & Disclaimer
  ensureSpace(70);
  y += 14;
  doc.setDrawColor(234, 234, 234);
  doc.line(margin, y, pageWidth - margin, y);
  y += 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text('Limitations & Coverage Disclaimer', margin, y);
  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(119, 119, 119);
  const disclaimerText =
    report.limitations ||
    'Coverage Notice: This report summarizes authorized passive external security observations (TLS, HTTP security headers, DNS records, cookie attributes, and publicly accessible endpoints). Absence of findings does not constitute a penetration test or guarantee complete application security.';
  const disclaimer = doc.splitTextToSize(disclaimerText, maxWidth);
  doc.text(disclaimer, margin, y);

  const safeFile = report.websiteName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`${safeFile}-tekora-security-report.pdf`);
}
