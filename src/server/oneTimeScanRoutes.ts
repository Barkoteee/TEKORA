import type { Express, Response } from 'express';
import {
  AuthenticatedRequest,
  rateLimit,
  requireAuth,
  requirePlatformAdmin,
  requireRole,
} from './auth.ts';
import { addAuditLog, loadState, saveState } from './store.ts';
import {
  adminConfirmOneTimeOrderPayment,
  adminRejectOneTimeOrder,
  attachAndRunDeepAuditForOrder,
  createOneTimeScanOrder,
  deleteStoredOneTimeScanPdf,
  getOrBuildOneTimeOrderPdf,
  getOrBuildOneTimeScanPdf,
  rescanStandaloneOneTimeScan,
  runStandaloneOneTimeScan,
  sanitizeOneTimeOrderForClient,
  startOneTimeOrderScanJob,
  submitOneTimeOrderPaymentReference,
} from './oneTimeScanService.ts';
import {
  DeepAuditKind,
  ONE_TIME_DEEP_AUDIT_PRICE_ETB,
  ONE_TIME_SCAN_PRICE_ETB,
  OneTimeScan,
  OneTimeScanOrder,
  OneTimeScanTier,
} from '../shared/types.ts';

function sendOneTimePdfDownload(res: Response, buffer: Buffer, scan: OneTimeScan) {
  const safeBase =
    scan.websiteName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'website';
  const fileName = `tekora-${scan.referenceCode.toLowerCase()}-${safeBase}-one-time-report.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Tekora-Report-Id', scan.id);
  res.setHeader('X-Tekora-Report-Version', scan.templateVersion || '1');
  res.send(buffer);
}

export function registerOneTimeScanRoutes(app: Express) {
  // ---------- CUSTOMER / AGENCY ONE-TIME SCANS ----------

  app.get('/api/one-time-scans', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = loadState();
    const scans = state.oneTimeScans.filter((s) => s.agencyId === req.auth!.agency.id);
    res.json({ scans });
  });

  app.post(
    '/api/one-time-scans',
    requireAuth,
    rateLimit('one_time_scan_create', 20, 10 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { user, agency } = req.auth!;
        const { websiteName, websiteUrl, authorizationConfirmed, scopeNotes } = req.body || {};

        const scan = await runStandaloneOneTimeScan({
          agencyId: agency.id,
          agencyName: agency.name,
          actorUserId: user.id,
          actorName: user.name,
          actorEmail: user.email,
          websiteName: String(websiteName || ''),
          websiteUrl: String(websiteUrl || ''),
          authorizationConfirmed: Boolean(authorizationConfirmed),
          scopeNotes: typeof scopeNotes === 'string' ? scopeNotes : undefined,
        });

        res.status(201).json({ scan });
      } catch (err: any) {
        res.status(400).json({
          error: err?.message || 'Unable to run one-time security scan.',
        });
      }
    }
  );

  app.get('/api/one-time-scans/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = loadState();
    const scan = state.oneTimeScans.find(
      (s) => s.id === req.params.id && s.agencyId === req.auth!.agency.id
    );
    if (!scan) {
      return res.status(404).json({ error: 'One-time scan not found.' });
    }
    res.json({ scan });
  });

  app.get('/api/one-time-scans/:id/pdf', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const state = loadState();
      const scan = state.oneTimeScans.find(
        (s) => s.id === req.params.id && s.agencyId === req.auth!.agency.id
      );
      if (!scan) {
        return res.status(404).json({ error: 'One-time scan not found.' });
      }
      const pdfBuffer = await getOrBuildOneTimeScanPdf(scan);
      sendOneTimePdfDownload(res, pdfBuffer, scan);
    } catch (err) {
      console.error('One-time scan PDF download error:', err);
      res.status(500).json({ error: 'Unable to generate or download one-time scan PDF.' });
    }
  });

  app.delete(
    '/api/one-time-scans/:id',
    requireAuth,
    requireRole(['Owner', 'Admin']),
    async (req: AuthenticatedRequest, res) => {
      const state = loadState();
      const idx = state.oneTimeScans.findIndex(
        (s) => s.id === req.params.id && s.agencyId === req.auth!.agency.id
      );
      if (idx === -1) {
        return res.status(404).json({ error: 'One-time scan not found.' });
      }
      const removed = state.oneTimeScans[idx];
      state.oneTimeScans.splice(idx, 1);
      deleteStoredOneTimeScanPdf(removed.pdfFileName);

      addAuditLog(state, {
        agencyId: req.auth!.agency.id,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.name,
        action: 'one_time_scan.deleted',
        target: `${removed.referenceCode} (${removed.websiteName})`,
        details: `Deleted one-time scan record.`,
      });
      await saveState();
      res.json({ ok: true });
    }
  );

  // ---------- ADMINISTRATOR ONE-TIME SCAN MANAGEMENT ----------

  app.get(
    '/api/admin/one-time-scans',
    requireAuth,
    requirePlatformAdmin,
    (_req: AuthenticatedRequest, res) => {
      const state = loadState();
      res.json({ scans: state.oneTimeScans });
    }
  );

  app.get(
    '/api/admin/one-time-scans/:id',
    requireAuth,
    requirePlatformAdmin,
    (req: AuthenticatedRequest, res) => {
      const state = loadState();
      const scan = state.oneTimeScans.find((s) => s.id === req.params.id);
      if (!scan) {
        return res.status(404).json({ error: 'One-time scan not found.' });
      }
      res.json({ scan });
    }
  );

  app.patch(
    '/api/admin/one-time-scans/:id',
    requireAuth,
    requirePlatformAdmin,
    async (req: AuthenticatedRequest, res) => {
      const state = loadState();
      const scan = state.oneTimeScans.find((s) => s.id === req.params.id);
      if (!scan) {
        return res.status(404).json({ error: 'One-time scan not found.' });
      }
      const { status, adminNotes } = req.body || {};
      if (status && ['Completed', 'Failed', 'Blocked'].includes(status)) {
        scan.status = status;
      }
      if (typeof adminNotes === 'string') {
        scan.adminNotes = adminNotes.trim() || undefined;
      }
      scan.reviewedByName = req.auth!.user.name;
      scan.reviewedAt = new Date().toISOString();
      scan.updatedAt = scan.reviewedAt;

      addAuditLog(state, {
        agencyId: scan.agencyId,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.name,
        action: 'admin.one_time_scan_updated',
        target: `${scan.referenceCode} (${scan.websiteName})`,
        details: `Status: ${scan.status}.`,
      });

      await saveState();
      res.json({ scan });
    }
  );

  app.post(
    '/api/admin/one-time-scans/:id/rescan',
    requireAuth,
    requirePlatformAdmin,
    rateLimit('admin_one_time_rescan', 20, 10 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const scan = await rescanStandaloneOneTimeScan({
          scanId: req.params.id,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.name,
        });
        res.json({ scan });
      } catch (err: any) {
        res.status(400).json({
          error: err?.message || 'Unable to re-run one-time scan.',
        });
      }
    }
  );

  app.get(
    '/api/admin/one-time-scans/:id/pdf',
    requireAuth,
    requirePlatformAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const state = loadState();
        const scan = state.oneTimeScans.find((s) => s.id === req.params.id);
        if (!scan) {
          return res.status(404).json({ error: 'One-time scan not found.' });
        }
        const pdfBuffer = await getOrBuildOneTimeScanPdf(scan);
        sendOneTimePdfDownload(res, pdfBuffer, scan);
      } catch (err) {
        console.error('Admin one-time scan PDF download error:', err);
        res.status(500).json({ error: 'Unable to download one-time scan PDF.' });
      }
    }
  );

  // ---------- ONE-TIME SCAN ORDERS (4,500 ETB EXTERNAL · 6,500 ETB DEEP AUDIT) ----------

  function sendOneTimeOrderPdfDownload(res: Response, buffer: Buffer, order: OneTimeScanOrder) {
    const safeBase =
      order.businessName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'website';
    const fileName = `tekora-${order.referenceCode.toLowerCase()}-${safeBase}-security-report.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Tekora-Report-Id', order.id);
    res.setHeader('X-Tekora-Report-Version', order.templateVersion || '1');
    res.send(buffer);
  }

  // Public service metadata (authoritative dual-tier pricing & payment summary)
  app.get('/api/one-time-orders/pricing', (_req, res) => {
    res.json({
      serviceName: 'TEKORA One-Time Security Assessments',
      priceEtb: ONE_TIME_SCAN_PRICE_ETB,
      deepAuditPriceEtb: ONE_TIME_DEEP_AUDIT_PRICE_ETB,
      tiers: [
        {
          tier: 'external',
          name: 'External Surface Scan',
          priceEtb: ONE_TIME_SCAN_PRICE_ETB,
        },
        {
          tier: 'deep_audit',
          name: 'Full Deep Audit',
          priceEtb: ONE_TIME_DEEP_AUDIT_PRICE_ETB,
        },
      ],
      billingType: 'One-time payment',
    });
  });

  // Customer: list only their workspace's one-time scan orders
  app.get('/api/one-time-orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = loadState();
    const orders = state.oneTimeScanOrders
      .filter((o) => o.agencyId === req.auth!.agency.id)
      .map(sanitizeOneTimeOrderForClient);
    res.json({
      orders,
      priceEtb: ONE_TIME_SCAN_PRICE_ETB,
      deepAuditPriceEtb: ONE_TIME_DEEP_AUDIT_PRICE_ETB,
    });
  });

  // Customer: get a specific one-time scan order (strict cross-tenant check)
  app.get('/api/one-time-orders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const state = loadState();
    const order = state.oneTimeScanOrders.find(
      (o) => o.id === req.params.id && o.agencyId === req.auth!.agency.id
    );
    if (!order) {
      return res.status(404).json({ error: 'One-time scan order not found.' });
    }
    res.json({ order: sanitizeOneTimeOrderForClient(order) });
  });

  // Customer: place order (requires auth, public URL, mandatory authorization confirmation)
  // Server enforces authoritative pricing based on scanTier (4,500 ETB External or 6,500 ETB Full Deep Audit).
  app.post(
    '/api/one-time-orders',
    requireAuth,
    rateLimit('one_time_order_create', 20, 10 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { user, agency } = req.auth!;
        const {
          websiteUrl,
          businessName,
          contactEmail,
          additionalInfo,
          scanTier,
          deepAuditKind,
          deepAuditContent,
          authorizationConfirmed,
          idempotencyKey,
        } = req.body || {};

        const validTier: OneTimeScanTier = scanTier === 'deep_audit' ? 'deep_audit' : 'external';
        const validDeepKind: DeepAuditKind | undefined =
          deepAuditKind === 'firestore_rules' ||
          deepAuditKind === 'supabase_rls' ||
          deepAuditKind === 'package_json'
            ? deepAuditKind
            : undefined;

        const result = createOneTimeScanOrder({
          agencyId: agency.id,
          agencyName: agency.name,
          userId: user.id,
          customerName: user.name,
          businessName: String(businessName || ''),
          contactEmail: String(contactEmail || user.email),
          websiteUrl: String(websiteUrl || ''),
          additionalInfo: typeof additionalInfo === 'string' ? additionalInfo : undefined,
          scanTier: validTier,
          deepAuditKind: validDeepKind,
          deepAuditContent: typeof deepAuditContent === 'string' ? deepAuditContent : undefined,
          authorizationConfirmed: authorizationConfirmed === true,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
        });

        await saveState();
        res.status(result.deduplicated ? 200 : 201).json({
          order: sanitizeOneTimeOrderForClient(result.order),
          deduplicated: result.deduplicated,
        });
      } catch (err: any) {
        res.status(400).json({
          error: err?.message || 'Unable to create one-time security scan order.',
        });
      }
    }
  );

  // Customer: attach or run internal Deep Audit inputs for a Full Deep Audit order
  app.post(
    '/api/one-time-orders/:id/deep-audit',
    requireAuth,
    rateLimit('one_time_order_deep_audit', 20, 10 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { deepAuditKind, content } = req.body || {};
        const order = await attachAndRunDeepAuditForOrder({
          orderId: req.params.id,
          agencyId: req.auth!.agency.id,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.name,
          deepAuditKind: String(deepAuditKind || 'firestore_rules') as DeepAuditKind,
          content: String(content || ''),
        });
        res.json({ order: sanitizeOneTimeOrderForClient(order) });
      } catch (err: any) {
        res.status(400).json({
          error: err?.message || 'Unable to attach Deep Audit input.',
        });
      }
    }
  );

  // Customer: submit manual payment transfer reference (never confirms payment on behalf of admin)
  app.patch(
    '/api/one-time-orders/:id/payment-reference',
    requireAuth,
    rateLimit('one_time_order_payref', 30, 10 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { paymentReference, paymentNote } = req.body || {};
        const order = await submitOneTimeOrderPaymentReference({
          orderId: req.params.id,
          agencyId: req.auth!.agency.id,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.name,
          paymentReference: String(paymentReference || ''),
          paymentNote: typeof paymentNote === 'string' ? paymentNote : undefined,
        });
        res.json({ order: sanitizeOneTimeOrderForClient(order) });
      } catch (err: any) {
        res.status(400).json({
          error: err?.message || 'Unable to record payment reference.',
        });
      }
    }
  );

  // Customer: download PDF report once generated
  app.get('/api/one-time-orders/:id/pdf', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const state = loadState();
      const order = state.oneTimeScanOrders.find(
        (o) => o.id === req.params.id && o.agencyId === req.auth!.agency.id
      );
      if (!order) {
        return res.status(404).json({ error: 'One-time scan order not found.' });
      }
      if (order.workflowStatus !== 'Report generated') {
        return res.status(400).json({
          error: 'The PDF report is not available yet. Complete payment verification and scan execution first.',
        });
      }
      const pdfBuffer = await getOrBuildOneTimeOrderPdf(order);
      sendOneTimeOrderPdfDownload(res, pdfBuffer, order);
    } catch (err: any) {
      console.error('One-time order PDF error:', err);
      res.status(500).json({ error: err?.message || 'Unable to download PDF report.' });
    }
  });

  // ---------- ADMINISTRATOR ONE-TIME ORDER MANAGEMENT ----------

  app.get(
    '/api/admin/one-time-orders',
    requireAuth,
    requirePlatformAdmin,
    (_req: AuthenticatedRequest, res) => {
      const state = loadState();
      res.json({
        orders: state.oneTimeScanOrders.map(sanitizeOneTimeOrderForClient),
        priceEtb: ONE_TIME_SCAN_PRICE_ETB,
        deepAuditPriceEtb: ONE_TIME_DEEP_AUDIT_PRICE_ETB,
      });
    }
  );

  app.post(
    '/api/admin/one-time-orders/:id/confirm-payment',
    requireAuth,
    requirePlatformAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { adminNotes, waiveFee } = req.body || {};
        const order = await adminConfirmOneTimeOrderPayment({
          orderId: req.params.id,
          adminUserId: req.auth!.user.id,
          adminName: req.auth!.user.name,
          adminNotes: typeof adminNotes === 'string' ? adminNotes : undefined,
          waiveFee: waiveFee === true,
        });
        res.json({ order: sanitizeOneTimeOrderForClient(order) });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Unable to confirm payment.' });
      }
    }
  );

  app.post(
    '/api/admin/one-time-orders/:id/deep-audit',
    requireAuth,
    requirePlatformAdmin,
    rateLimit('admin_one_time_order_deep_audit', 30, 10 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { deepAuditKind, content } = req.body || {};
        const order = await attachAndRunDeepAuditForOrder({
          orderId: req.params.id,
          actorUserId: req.auth!.user.id,
          actorName: req.auth!.user.name,
          deepAuditKind: String(deepAuditKind || 'firestore_rules') as DeepAuditKind,
          content: String(content || ''),
        });
        res.json({ order: sanitizeOneTimeOrderForClient(order) });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Unable to run Deep Audit on order.' });
      }
    }
  );

  app.post(
    '/api/admin/one-time-orders/:id/reject',
    requireAuth,
    requirePlatformAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { reason } = req.body || {};
        const order = await adminRejectOneTimeOrder({
          orderId: req.params.id,
          adminUserId: req.auth!.user.id,
          adminName: req.auth!.user.name,
          reason: String(reason || ''),
        });
        res.json({ order: sanitizeOneTimeOrderForClient(order) });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Unable to reject order.' });
      }
    }
  );

  app.post(
    '/api/admin/one-time-orders/:id/start-scan',
    requireAuth,
    requirePlatformAdmin,
    rateLimit('admin_one_time_order_scan', 30, 10 * 60 * 1000),
    async (req: AuthenticatedRequest, res) => {
      try {
        const order = await startOneTimeOrderScanJob({
          orderId: req.params.id,
          adminUserId: req.auth!.user.id,
          adminName: req.auth!.user.name,
        });
        res.status(202).json({ order: sanitizeOneTimeOrderForClient(order) });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Unable to start security scan.' });
      }
    }
  );

  app.patch(
    '/api/admin/one-time-orders/:id/notes',
    requireAuth,
    requirePlatformAdmin,
    async (req: AuthenticatedRequest, res) => {
      const state = loadState();
      const order = state.oneTimeScanOrders.find((o) => o.id === req.params.id);
      if (!order) {
        return res.status(404).json({ error: 'One-time scan order not found.' });
      }
      const { adminNotes } = req.body || {};
      order.adminNotes = typeof adminNotes === 'string' ? adminNotes.trim() || undefined : order.adminNotes;
      order.updatedAt = new Date().toISOString();
      addAuditLog(state, {
        agencyId: order.agencyId,
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.name,
        action: 'admin.one_time_order_note_updated',
        target: `${order.referenceCode} (${order.hostname})`,
        details: 'Updated administrator review note.',
      });
      await saveState();
      res.json({ order: sanitizeOneTimeOrderForClient(order) });
    }
  );

  app.get(
    '/api/admin/one-time-orders/:id/pdf',
    requireAuth,
    requirePlatformAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const state = loadState();
        const order = state.oneTimeScanOrders.find((o) => o.id === req.params.id);
        if (!order) {
          return res.status(404).json({ error: 'One-time scan order not found.' });
        }
        if (order.workflowStatus !== 'Report generated') {
          return res.status(400).json({ error: 'Report has not been generated for this order yet.' });
        }
        const pdfBuffer = await getOrBuildOneTimeOrderPdf(order);
        sendOneTimeOrderPdfDownload(res, pdfBuffer, order);
      } catch (err: any) {
        console.error('Admin one-time order PDF error:', err);
        res.status(500).json({ error: err?.message || 'Unable to download PDF report.' });
      }
    }
  );
}
