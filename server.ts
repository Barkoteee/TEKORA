import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  AuthenticatedRequest,
  hashPassword,
  rateLimit,
  requireAuth,
  requirePlatformAdmin,
  requireRole,
  revokeToken,
  signSessionToken,
  toPublicUser,
  verifyPassword,
} from './src/server/auth.ts';
import { computeNextScanAt, executeWebsiteScan } from './src/server/scanRunner.ts';
import { registerOneTimeScanRoutes } from './src/server/oneTimeScanRoutes.ts';
import { validatePublicUrl } from './src/server/scanner.ts';
import { runDeepAuditAnalysis } from './src/server/deepAuditAnalyzer.ts';
import {
  buildAvailabilityAndTlsSummaries,
  computeReportFingerprint,
  generateSecurityAssessmentPdfBuffer,
  readReportPdfFromDisk,
  REPORT_TEMPLATE_VERSION,
  reportPdfExists,
  saveReportPdfToDisk,
} from './src/server/pdfReport.ts';
import { addAuditLog, ensureStoreLoaded, generateId, getStoreHealthStatus, initStore, loadState, queueOutboxEmail, saveState } from './src/server/store.ts';
import { getPlanById } from './src/shared/plans.ts';
import {
  Agency,
  AgencyMembership,
  AssessmentRequest,
  AssessmentRequestStatus,
  AuthorizationRecord,
  BillingCycle,
  BillingInvoice,
  Company,
  ContactSubmission,
  Customer,
  DeepAuditKind,
  DeepAuditRecord,
  MonitoringFrequency,
  PlanConfig,
  PlanId,
  Role,
  SecurityReport,
  User,
  Website,
} from './src/shared/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers on API responses
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Ensure database state (Supabase when configured) is loaded before handling API routes
app.use('/api', async (_req, res, next) => {
  try {
    await ensureStoreLoaded();
    next();
  } catch (err) {
    console.error('Store initialization error:', err);
    res.status(503).json({ error: 'Database is temporarily unavailable. Please try again.' });
  }
});

// Helper to validate email
function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// ---------- PUBLIC ROUTES ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'tekora-api', store: getStoreHealthStatus() });
});

app.get('/api/plans', (_req, res) => {
  const state = loadState();
  res.json({ plans: state.plans });
});

function notifyPlatformAdmins(params: {
  title: string;
  message: string;
  actionUrl: string;
  subject: string;
}) {
  const state = loadState();
  const adminUsers = state.users.filter((u) => u.isPlatformAdmin);
  const seenAgencies = new Set<string>();
  for (const admin of adminUsers) {
    const mem = state.memberships.find((m) => m.userId === admin.id && m.status === 'active');
    if (!mem || seenAgencies.has(mem.agencyId)) continue;
    seenAgencies.add(mem.agencyId);
    state.notifications.unshift({
      id: generateId('ntf'),
      agencyId: mem.agencyId,
      websiteName: 'Assessment Queue',
      type: 'config_change',
      title: params.title,
      message: params.message,
      read: false,
      emailQueued: true,
      createdAt: new Date().toISOString(),
    });
    queueOutboxEmail(state, {
      agencyId: mem.agencyId,
      to: admin.email,
      subject: params.subject,
      preview: params.message,
      kind: 'security_alert',
      actionUrl: params.actionUrl,
    });
  }
}

app.post('/api/assessment-requests', rateLimit('public_assessment_req', 15, 15 * 60 * 1000), async (req, res) => {
  try {
    const {
      companyName,
      contactName,
      email,
      phone,
      websiteUrl,
      businessType,
      description,
      authorizationConfirmed,
    } = req.body || {};

    if (!companyName || typeof companyName !== 'string' || companyName.trim().length < 2) {
      return res.status(400).json({ error: 'Company name is required (minimum 2 characters).' });
    }
    if (!contactName || typeof contactName !== 'string' || contactName.trim().length < 2) {
      return res.status(400).json({ error: "Contact person's full name is required." });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid business email address.' });
    }
    if (!phone || typeof phone !== 'string' || phone.trim().length < 6) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }
    if (!websiteUrl || typeof websiteUrl !== 'string') {
      return res.status(400).json({ error: 'Target website URL is required.' });
    }
    if (!businessType || typeof businessType !== 'string' || businessType.trim().length < 2) {
      return res.status(400).json({ error: 'Please select or enter your business type.' });
    }
    if (!description || typeof description !== 'string' || description.trim().length < 10) {
      return res.status(400).json({ error: 'Please describe the requested assessment (at least 10 characters).' });
    }
    if (authorizationConfirmed !== true) {
      return res.status(400).json({
        error: 'You must confirm domain ownership or written authorization before submitting a request.',
      });
    }

    let validated: URL;
    try {
      validated = validatePublicUrl(websiteUrl);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Invalid or restricted website URL.' });
    }

    const normalizedUrl = `${validated.protocol}//${validated.host}${validated.pathname === '/' ? '' : validated.pathname}`.toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();
    const state = loadState();

    // Prevent duplicate active assessment requests for the same domain and email
    const duplicate = state.assessmentRequests.find(
      (r) =>
        r.normalizedUrl === normalizedUrl &&
        r.email.toLowerCase() === normalizedEmail &&
        r.status !== 'Completed' &&
        r.status !== 'Rejected'
    );
    if (duplicate) {
      return res.status(409).json({
        error: `An active assessment request (${duplicate.referenceCode}) is already on file for ${normalizedUrl}. Our team is reviewing it.`,
      });
    }

    const now = new Date().toISOString();

    // Upsert company record
    let company = state.companies.find(
      (c) =>
        c.name.toLowerCase() === companyName.trim().toLowerCase() ||
        c.websiteUrl.toLowerCase() === normalizedUrl
    );
    if (!company) {
      company = {
        id: generateId('cmp'),
        name: companyName.trim(),
        businessType: businessType.trim(),
        websiteUrl: normalizedUrl,
        country: 'Ethiopia',
        createdAt: now,
        updatedAt: now,
      };
      state.companies.unshift(company);
    } else {
      company.businessType = businessType.trim();
      company.updatedAt = now;
    }

    // Upsert customer record
    let customer = state.customers.find((c) => c.email.toLowerCase() === normalizedEmail);
    if (!customer) {
      customer = {
        id: generateId('cus'),
        companyId: company.id,
        companyName: company.name,
        contactName: contactName.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        country: 'Ethiopia',
        createdAt: now,
        updatedAt: now,
      };
      state.customers.unshift(customer);
    } else {
      customer.contactName = contactName.trim();
      customer.phone = phone.trim();
      customer.companyId = company.id;
      customer.companyName = company.name;
      customer.updatedAt = now;
    }

    const reqId = generateId('req');
    const authId = generateId('aut');
    const referenceCode = `TEK-${String(state.assessmentRequests.length + 101).padStart(4, '0')}`;

    const authRecord: AuthorizationRecord = {
      id: authId,
      assessmentRequestId: reqId,
      websiteUrl: normalizedUrl,
      submittedAuthorizationConfirmed: true,
      submittedAt: now,
      scopeApproved: false,
    };

    const requestRecord: AssessmentRequest = {
      id: reqId,
      referenceCode,
      customerId: customer.id,
      companyId: company.id,
      companyName: company.name,
      contactName: contactName.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      websiteUrl: websiteUrl.trim(),
      normalizedUrl,
      businessType: businessType.trim(),
      description: description.trim(),
      authorizationConfirmed: true,
      status: 'New',
      authorizationRecordId: authId,
      reportIds: [],
      internalNotes: [],
      progressLog: [
        {
          id: generateId('prg'),
          timestamp: now,
          actorName: contactName.trim(),
          label: 'Assessment request submitted',
          status: 'completed',
          note: 'Awaiting TEKORA review and explicit written authorization verification. No automated scan was initiated.',
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    state.authorizationRecords.unshift(authRecord);
    state.assessmentRequests.unshift(requestRecord);

    notifyPlatformAdmins({
      title: `New Assessment Request: ${company.name}`,
      message: `${referenceCode} submitted by ${contactName.trim()} (${normalizedEmail}) for ${normalizedUrl}. Pending authorization verification.`,
      actionUrl: `/app/assessments`,
      subject: `[TEKORA Admin] New Assessment Request ${referenceCode} — ${company.name}`,
    });

    await saveState();

    // Return only public confirmation summary (never expose internalNotes or admin records)
    res.status(201).json({
      ok: true,
      referenceCode,
      status: requestRecord.status,
      companyName: requestRecord.companyName,
      websiteUrl: requestRecord.normalizedUrl,
      createdAt: requestRecord.createdAt,
    });
  } catch (err) {
    console.error('Assessment request error:', err);
    res.status(500).json({ error: 'Unable to record assessment request right now.' });
  }
});

app.post('/api/contact', rateLimit('public_contact', 15, 15 * 60 * 1000), async (req, res) => {
  try {
    const { name, email, company, phone, subject, message } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please provide your name.' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!subject || typeof subject !== 'string' || subject.trim().length < 3) {
      return res.status(400).json({ error: 'Please enter a subject (at least 3 characters).' });
    }
    if (!message || typeof message !== 'string' || message.trim().length < 10) {
      return res.status(400).json({ error: 'Please include a message (at least 10 characters).' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const state = loadState();
    const fiveMinAgo = Date.now() - 5 * 60 * 1000;
    const duplicate = state.contactSubmissions.find(
      (c) =>
        c.email === normalizedEmail &&
        c.message.trim() === message.trim() &&
        new Date(c.createdAt).getTime() >= fiveMinAgo
    );
    if (duplicate) {
      return res.status(409).json({ error: 'This inquiry was already received a moment ago.' });
    }

    const now = new Date().toISOString();
    const entry: ContactSubmission = {
      id: generateId('cnt'),
      name: name.trim(),
      email: normalizedEmail,
      company: typeof company === 'string' && company.trim() ? company.trim() : undefined,
      phone: typeof phone === 'string' && phone.trim() ? phone.trim() : undefined,
      subject: subject.trim(),
      message: message.trim(),
      status: 'New',
      createdAt: now,
      updatedAt: now,
    };

    state.contactSubmissions.unshift(entry);
    notifyPlatformAdmins({
      title: `New Contact Inquiry: ${entry.subject}`,
      message: `From ${entry.name} (${entry.email}): ${entry.message.slice(0, 140)}`,
      actionUrl: `/app/assessments`,
      subject: `[TEKORA Inquiry] ${entry.subject}`,
    });

    await saveState();
    res.status(201).json({ ok: true, id: entry.id, createdAt: entry.createdAt });
  } catch (err) {
    console.error('Contact submission error:', err);
    res.status(500).json({ error: 'Unable to send your message right now.' });
  }
});

// Admin bootstrap / status endpoints
app.get('/api/auth/admin-bootstrap-status', (_req, res) => {
  const state = loadState();
  const hasPlatformAdmin = state.users.some((u) => u.isPlatformAdmin);
  const passcodeConfigured = Boolean(
    process.env.TEKORA_ADMIN_PASSCODE && process.env.TEKORA_ADMIN_PASSCODE.trim().length > 0
  );
  res.json({ hasPlatformAdmin, passcodeConfigured });
});

app.post('/api/auth/admin-bootstrap', rateLimit('admin_bootstrap', 10, 15 * 60 * 1000), async (req, res) => {
  try {
    const passcodeEnv = process.env.TEKORA_ADMIN_PASSCODE?.trim();
    if (passcodeEnv) {
      return res.status(403).json({
        error: 'Environment administrator credentials are configured. Sign in with the configured passcode.',
      });
    }
    const state = loadState();
    if (state.users.some((u) => u.isPlatformAdmin)) {
      return res.status(409).json({ error: 'A TEKORA platform administrator account has already been claimed.' });
    }

    const { name, email, password } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Administrator full name is required.' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid administrator email is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const now = new Date().toISOString();
    const userId = generateId('usr');
    const agencyId = generateId('agy');

    const adminUser: User = {
      id: userId,
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      emailVerified: true,
      isPlatformAdmin: true,
      createdAt: now,
      lastLoginAt: now,
    };

    const opsAgency: Agency = {
      id: agencyId,
      name: 'TEKORA Ethiopia Operations',
      contactEmail: normalizedEmail,
      country: 'Ethiopia',
      planId: 'agency_enterprise',
      billingCycle: 'annual',
      subscriptionStatus: 'active',
      notificationPreferences: {
        emailOnCritical: true,
        emailOnHigh: true,
        emailOnTlsExpiry: true,
        emailOnConfigChange: true,
        emailOnScanFailure: true,
        digestFrequency: 'immediate',
      },
      securityPreferences: {
        requireAuthorizationConfirmation: true,
        autoResolveFixedFindings: true,
        sessionTimeoutHours: 24,
        enforceStrongPasswords: true,
      },
      createdAt: now,
    };

    const membership: AgencyMembership = {
      id: generateId('mem'),
      agencyId,
      userId,
      email: normalizedEmail,
      name: adminUser.name,
      role: 'Owner',
      status: 'active',
      invitedAt: now,
      joinedAt: now,
    };

    state.users.push(adminUser);
    state.agencies.push(opsAgency);
    state.memberships.push(membership);

    addAuditLog(state, {
      agencyId,
      actorUserId: userId,
      actorName: adminUser.name,
      action: 'admin.claimed',
      target: normalizedEmail,
      details: 'Claimed initial TEKORA platform administrator account.',
    });

    await saveState();
    const token = signSessionToken(userId, agencyId, 24);
    const plan = getPlanById(state.plans, opsAgency.planId);

    res.status(201).json({
      token,
      user: toPublicUser(adminUser),
      agency: opsAgency,
      membership,
      plan,
    });
  } catch (err) {
    console.error('Admin bootstrap error:', err);
    res.status(500).json({ error: 'Unable to claim administrator access.' });
  }
});

app.post('/api/auth/admin-passcode-login', rateLimit('admin_passcode_login', 10, 15 * 60 * 1000), async (req, res) => {
  try {
    const passcodeEnv = process.env.TEKORA_ADMIN_PASSCODE?.trim();
    if (!passcodeEnv) {
      return res.status(400).json({ error: 'Environment admin passcode sign-in is not configured.' });
    }
    const { email, passcode } = req.body || {};
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid administrator email is required.' });
    }
    if (!passcode || typeof passcode !== 'string') {
      return res.status(400).json({ error: 'Administrator passcode is required.' });
    }

    const expectedEmail = process.env.TEKORA_ADMIN_EMAIL?.trim().toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();
    if (expectedEmail && normalizedEmail !== expectedEmail) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const a = Buffer.from(passcode);
    const b = Buffer.from(passcodeEnv);
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!match) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const state = loadState();
    const now = new Date().toISOString();
    let adminUser = state.users.find((u) => u.email.toLowerCase() === normalizedEmail && u.isPlatformAdmin);

    if (!adminUser) {
      const existingNonAdmin = state.users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (existingNonAdmin) {
        return res.status(409).json({ error: 'This email belongs to a standard workspace account.' });
      }
      const userId = generateId('usr');
      const agencyId = generateId('agy');
      adminUser = {
        id: userId,
        name: 'TEKORA Administrator',
        email: normalizedEmail,
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        emailVerified: true,
        isPlatformAdmin: true,
        createdAt: now,
        lastLoginAt: now,
      };
      const opsAgency: Agency = {
        id: agencyId,
        name: 'TEKORA Ethiopia Operations',
        contactEmail: normalizedEmail,
        country: 'Ethiopia',
        planId: 'agency_enterprise',
        billingCycle: 'annual',
        subscriptionStatus: 'active',
        notificationPreferences: {
          emailOnCritical: true,
          emailOnHigh: true,
          emailOnTlsExpiry: true,
          emailOnConfigChange: true,
          emailOnScanFailure: true,
          digestFrequency: 'immediate',
        },
        securityPreferences: {
          requireAuthorizationConfirmation: true,
          autoResolveFixedFindings: true,
          sessionTimeoutHours: 24,
          enforceStrongPasswords: true,
        },
        createdAt: now,
      };
      const membership: AgencyMembership = {
        id: generateId('mem'),
        agencyId,
        userId,
        email: normalizedEmail,
        name: adminUser.name,
        role: 'Owner',
        status: 'active',
        invitedAt: now,
        joinedAt: now,
      };
      state.users.push(adminUser);
      state.agencies.push(opsAgency);
      state.memberships.push(membership);
    } else {
      adminUser.lastLoginAt = now;
    }

    const membership = state.memberships.find((m) => m.userId === adminUser!.id && m.status === 'active')!;
    const agency = state.agencies.find((a) => a.id === membership.agencyId)!;
    const plan = getPlanById(state.plans, agency.planId);

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: adminUser.id,
      actorName: adminUser.name,
      action: 'admin.passcode_login',
      target: normalizedEmail,
      details: 'Signed in via configured platform administrator passcode.',
    });

    await saveState();
    const token = signSessionToken(adminUser.id, agency.id, agency.securityPreferences.sessionTimeoutHours);
    res.json({
      token,
      user: toPublicUser(adminUser),
      agency,
      membership,
      plan,
    });
  } catch (err) {
    console.error('Admin passcode login error:', err);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

// ---------- AUTH ROUTES ----------

app.post('/api/auth/register', rateLimit('auth_register', 20, 15 * 60 * 1000), async (req, res) => {
  try {
    const { name, email, password, agencyName } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid work email address.' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (!agencyName || typeof agencyName !== 'string' || agencyName.trim().length < 2) {
      return res.status(400).json({ error: 'Agency or organization name is required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const state = loadState();
    if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const now = new Date().toISOString();
    const verificationToken = crypto.randomBytes(24).toString('hex');
    const userId = generateId('usr');
    const agencyId = generateId('agy');

    const newUser: User = {
      id: userId,
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      emailVerified: false,
      verificationToken,
      createdAt: now,
      lastLoginAt: now,
    };

    const newAgency: Agency = {
      id: agencyId,
      name: agencyName.trim(),
      contactEmail: normalizedEmail,
      planId: 'essential',
      billingCycle: 'monthly',
      subscriptionStatus: 'trialing',
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      notificationPreferences: {
        emailOnCritical: true,
        emailOnHigh: true,
        emailOnTlsExpiry: true,
        emailOnConfigChange: true,
        emailOnScanFailure: true,
        digestFrequency: 'immediate',
      },
      securityPreferences: {
        requireAuthorizationConfirmation: true,
        autoResolveFixedFindings: true,
        sessionTimeoutHours: 24,
        enforceStrongPasswords: true,
      },
      createdAt: now,
    };

    const membership: AgencyMembership = {
      id: generateId('mem'),
      agencyId,
      userId,
      email: normalizedEmail,
      name: newUser.name,
      role: 'Owner',
      status: 'active',
      invitedAt: now,
      joinedAt: now,
    };

    const initialInvoice: BillingInvoice = {
      id: generateId('inv'),
      agencyId,
      planId: 'essential',
      planName: 'Essential',
      billingCycle: 'monthly',
      amountEtb: 0,
      status: 'trial',
      issuedAt: now,
      periodLabel: '14-Day Evaluation Trial (Essential)',
    };

    state.users.push(newUser);
    state.agencies.push(newAgency);
    state.memberships.push(membership);
    state.invoices.unshift(initialInvoice);

    queueOutboxEmail(state, {
      agencyId,
      to: normalizedEmail,
      subject: 'Verify your TEKORA email address',
      preview: `Confirm your email address for ${newAgency.name} using verification token ${verificationToken}.`,
      kind: 'verification',
      actionUrl: `/verify-email?token=${verificationToken}`,
    });

    addAuditLog(state, {
      agencyId,
      actorUserId: userId,
      actorName: newUser.name,
      action: 'agency.created',
      target: newAgency.name,
      details: 'Registered new TEKORA agency workspace on 14-day Essential evaluation trial.',
    });

    await saveState();
    const token = signSessionToken(userId, agencyId, newAgency.securityPreferences.sessionTimeoutHours);
    const plan = getPlanById(state.plans, newAgency.planId);

    res.status(201).json({
      token,
      user: toPublicUser(newUser),
      agency: newAgency,
      membership,
      plan,
      verificationPreviewToken: verificationToken,
    });
  } catch (err: any) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

app.post('/api/auth/login', rateLimit('auth_login', 30, 15 * 60 * 1000), async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const state = loadState();
    const user = state.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const membership = state.memberships.find((m) => m.userId === user.id && m.status === 'active');
    if (!membership) {
      return res.status(403).json({ error: 'No active agency membership found for this account.' });
    }
    const agency = state.agencies.find((a) => a.id === membership.agencyId);
    if (!agency) {
      return res.status(404).json({ error: 'Associated agency not found.' });
    }

    user.lastLoginAt = new Date().toISOString();
    await saveState();

    const token = signSessionToken(user.id, agency.id, agency.securityPreferences.sessionTimeoutHours);
    const plan = getPlanById(state.plans, agency.planId);

    res.json({
      token,
      user: toPublicUser(user),
      agency,
      membership,
      plan,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (req.auth) {
      await revokeToken(req.auth.token, req.auth.tokenExp);
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Logout failed.' });
  }
});

app.post('/api/auth/verify-email', rateLimit('auth_verify', 20, 15 * 60 * 1000), async (req, res) => {
  try {
    const { token } = req.body || {};
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ error: 'Verification token is required.' });
    }
    const state = loadState();
    const user = state.users.find((u) => u.verificationToken === token.trim());
    if (!user) {
      return res.status(400).json({ error: 'Invalid or already used verification token.' });
    }
    user.emailVerified = true;
    user.verificationToken = undefined;
    await saveState();
    res.json({ ok: true, email: user.email });
  } catch {
    res.status(500).json({ error: 'Email verification failed.' });
  }
});

app.post('/api/auth/resend-verification', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { user, agency } = req.auth!;
    if (user.emailVerified) {
      return res.json({ ok: true, alreadyVerified: true });
    }
    const state = loadState();
    const freshUser = state.users.find((u) => u.id === user.id)!;
    const token = crypto.randomBytes(24).toString('hex');
    freshUser.verificationToken = token;
    queueOutboxEmail(state, {
      agencyId: agency.id,
      to: freshUser.email,
      subject: 'Verify your TEKORA email address',
      preview: `Verification token: ${token}`,
      kind: 'verification',
      actionUrl: `/verify-email?token=${token}`,
    });
    await saveState();
    res.json({ ok: true, verificationPreviewToken: token });
  } catch {
    res.status(500).json({ error: 'Unable to resend verification email.' });
  }
});

app.post('/api/auth/forgot-password', rateLimit('auth_forgot', 15, 15 * 60 * 1000), async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    const state = loadState();
    const user = state.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    let previewResetToken: string | undefined;
    if (user) {
      const resetToken = crypto.randomBytes(24).toString('hex');
      user.resetToken = resetToken;
      user.resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const membership = state.memberships.find((m) => m.userId === user.id);
      if (membership) {
        queueOutboxEmail(state, {
          agencyId: membership.agencyId,
          to: user.email,
          subject: 'Reset your TEKORA password',
          preview: `Password reset token: ${resetToken}`,
          kind: 'password_reset',
          actionUrl: `/reset-password?token=${resetToken}`,
        });
      }
      previewResetToken = resetToken;
      await saveState();
    }
    res.json({
      ok: true,
      message: 'If an account matches that email, password reset instructions have been issued.',
      previewResetToken,
    });
  } catch {
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

app.post('/api/auth/reset-password', rateLimit('auth_reset', 15, 15 * 60 * 1000), async (req, res) => {
  try {
    const { token, newPassword } = req.body || {};
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ error: 'Reset token is required.' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }
    const state = loadState();
    const user = state.users.find((u) => u.resetToken === token.trim());
    if (!user || !user.resetTokenExpiresAt || new Date(user.resetTokenExpiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Reset token is invalid or expired.' });
    }
    user.passwordHash = hashPassword(newPassword);
    user.resetToken = undefined;
    user.resetTokenExpiresAt = undefined;
    await saveState();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});

// ---------- AUTHENTICATED TENANT-ISOLATED ROUTES ----------

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const { user, agency, membership } = req.auth!;
  const plan = getPlanById(state.plans, agency.planId);
  const outbox = state.emailOutbox.filter((e) => e.agencyId === agency.id).slice(0, 20);
  res.json({
    user: toPublicUser(user),
    agency,
    membership,
    plan,
    emailOutbox: outbox,
  });
});

app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const agencyId = req.auth!.agency.id;

  const websites = state.websites.filter((w) => w.agencyId === agencyId);
  const findings = state.findings.filter((f) => f.agencyId === agencyId);
  const scans = state.scans.filter((s) => s.agencyId === agencyId);
  const notifications = state.notifications.filter((n) => n.agencyId === agencyId);

  const openFindings = findings.filter((f) => f.status !== 'Resolved');
  const criticalFindings = openFindings.filter(
    (f) => f.severity === 'Critical' || f.severity === 'High'
  ).length;
  const warnings = openFindings.filter(
    (f) => f.severity === 'Medium' || f.severity === 'Low'
  ).length;
  const healthyWebsites = websites.filter((w) => w.posture === 'Healthy').length;

  res.json({
    metrics: {
      websitesMonitored: websites.length,
      criticalFindings,
      warnings,
      healthyWebsites,
    },
    websites: websites.slice(0, 10),
    recentFindings: openFindings.slice(0, 6),
    recentScans: scans.slice(0, 8),
    latestNotifications: notifications.slice(0, 6),
    unreadNotifications: notifications.filter((n) => !n.read).length,
  });
});

// ---------- WEBSITES ----------

app.get('/api/websites', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const websites = state.websites.filter((w) => w.agencyId === req.auth!.agency.id);
  res.json({ websites });
});

app.post('/api/websites', requireAuth, rateLimit('add_website', 30, 15 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
  try {
    const { name, url, clientName, frequency, authorizationConfirmed, runInitialScan } = req.body || {};
    const { user, agency } = req.auth!;
    const state = loadState();
    const plan = getPlanById(state.plans, agency.planId);

    const existingWebsites = state.websites.filter((w) => w.agencyId === agency.id);
    if (existingWebsites.length >= plan.maxWebsites) {
      return res.status(403).json({
        error: `Your ${plan.name} plan allows up to ${plan.maxWebsites} monitored website(s). Upgrade your plan in Settings to add more.`,
      });
    }

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Website name must be at least 2 characters.' });
    }
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Website URL is required.' });
    }
    if (authorizationConfirmed !== true) {
      return res.status(400).json({
        error: 'Explicit authorization confirmation is required before monitoring a website.',
      });
    }

    let validated: URL;
    try {
      validated = validatePublicUrl(url);
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Invalid or restricted URL.' });
    }

    const freq: MonitoringFrequency =
      frequency && ['hourly', 'every_6h', 'daily', 'weekly'].includes(frequency)
        ? frequency
        : 'daily';
    if (!plan.allowedFrequencies.includes(freq)) {
      return res.status(403).json({
        error: `Monitoring frequency "${freq}" is not available on the ${plan.name} plan.`,
      });
    }

    const normalizedUrl = `${validated.protocol}//${validated.host}${validated.pathname === '/' ? '' : validated.pathname}`;
    if (existingWebsites.some((w) => w.url.toLowerCase() === normalizedUrl.toLowerCase())) {
      return res.status(409).json({ error: 'This website URL is already registered in your agency.' });
    }

    const now = new Date().toISOString();
    const website: Website = {
      id: generateId('web'),
      agencyId: agency.id,
      name: name.trim(),
      url: normalizedUrl,
      hostname: validated.hostname.toLowerCase(),
      clientName: typeof clientName === 'string' && clientName.trim() ? clientName.trim() : undefined,
      frequency: freq,
      authorizedByUserId: user.id,
      authorizedConfirmedAt: now,
      posture: 'Pending',
      nextScanAt: computeNextScanAt(freq),
      criticalCount: 0,
      highCount: 0,
      warningCount: 0,
      passedCount: 0,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    state.websites.unshift(website);
    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'website.added',
      target: website.url,
      details: `Added ${website.name} (${freq} schedule, authorization confirmed).`,
    });
    await saveState();

    if (runInitialScan !== false) {
      const scanRes = await executeWebsiteScan({
        websiteId: website.id,
        agencyId: agency.id,
        trigger: 'manual',
        actorName: user.name,
        actorUserId: user.id,
      });
      return res.status(201).json({ website: scanRes.website, initialScan: scanRes.scan });
    }

    res.status(201).json({ website });
  } catch (err: any) {
    console.error('Add website error:', err);
    res.status(500).json({ error: err?.message || 'Unable to register website.' });
  }
});

app.get('/api/websites/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const agencyId = req.auth!.agency.id;
  const website = state.websites.find((w) => w.id === req.params.id && w.agencyId === agencyId);
  if (!website) {
    return res.status(404).json({ error: 'Website not found.' });
  }
  const scans = state.scans.filter((s) => s.websiteId === website.id && s.agencyId === agencyId);
  const findings = state.findings.filter((f) => f.websiteId === website.id && f.agencyId === agencyId);
  const latestScan = scans[0] || null;
  res.json({
    website,
    latestScan,
    scans: scans.slice(0, 25),
    findings,
  });
});

app.patch('/api/websites/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const { user, agency } = req.auth!;
    const website = state.websites.find((w) => w.id === req.params.id && w.agencyId === agency.id);
    if (!website) {
      return res.status(404).json({ error: 'Website not found.' });
    }
    const plan = getPlanById(state.plans, agency.planId);
    const { name, clientName, frequency, isActive } = req.body || {};

    if (typeof name === 'string' && name.trim().length >= 2) {
      website.name = name.trim();
    }
    if (clientName !== undefined) {
      website.clientName = typeof clientName === 'string' && clientName.trim() ? clientName.trim() : undefined;
    }
    if (frequency && ['hourly', 'every_6h', 'daily', 'weekly'].includes(frequency)) {
      if (!plan.allowedFrequencies.includes(frequency)) {
        return res.status(403).json({
          error: `Frequency "${frequency}" requires a higher subscription plan.`,
        });
      }
      website.frequency = frequency;
      website.nextScanAt = computeNextScanAt(frequency);
    }
    if (typeof isActive === 'boolean') {
      website.isActive = isActive;
    }
    website.updatedAt = new Date().toISOString();

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'website.updated',
      target: website.url,
      details: `Updated settings for ${website.name}.`,
    });
    await saveState();
    res.json({ website });
  } catch {
    res.status(500).json({ error: 'Unable to update website.' });
  }
});

app.delete('/api/websites/:id', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const { user, agency } = req.auth!;
    const idx = state.websites.findIndex((w) => w.id === req.params.id && w.agencyId === agency.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Website not found.' });
    }
    const [removed] = state.websites.splice(idx, 1);
    state.scans = state.scans.filter((s) => !(s.websiteId === removed.id && s.agencyId === agency.id));
    state.findings = state.findings.filter((f) => !(f.websiteId === removed.id && f.agencyId === agency.id));
    state.notifications = state.notifications.filter(
      (n) => !(n.websiteId === removed.id && n.agencyId === agency.id)
    );

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'website.removed',
      target: removed.url,
      details: `Removed ${removed.name} from monitoring.`,
    });
    await saveState();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Unable to remove website.' });
  }
});

app.post('/api/websites/:id/scan', requireAuth, rateLimit('manual_scan', 25, 10 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
  try {
    const { user, agency } = req.auth!;
    const result = await executeWebsiteScan({
      websiteId: req.params.id,
      agencyId: agency.id,
      trigger: 'manual',
      actorName: user.name,
      actorUserId: user.id,
    });
    res.json(result);
  } catch (err: any) {
    res.status(404).json({ error: err?.message || 'Unable to run scan.' });
  }
});

// ---------- FINDINGS ----------

app.get('/api/findings', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const findings = state.findings.filter((f) => f.agencyId === req.auth!.agency.id);
  res.json({ findings });
});

app.patch('/api/findings/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { status, note } = req.body || {};
    if (!['Open', 'Reviewed', 'Resolved'].includes(status)) {
      return res.status(400).json({ error: 'Invalid finding status.' });
    }
    const state = loadState();
    const { user, agency } = req.auth!;
    const finding = state.findings.find((f) => f.id === req.params.id && f.agencyId === agency.id);
    if (!finding) {
      return res.status(404).json({ error: 'Finding not found.' });
    }

    const now = new Date().toISOString();
    finding.status = status;
    if (status === 'Reviewed') {
      finding.reviewedBy = user.name;
    } else if (status === 'Resolved') {
      finding.resolvedAt = now;
    } else {
      finding.resolvedAt = undefined;
    }

    const actionMap: Record<string, 'reviewed' | 'resolved' | 'reopened'> = {
      Reviewed: 'reviewed',
      Resolved: 'resolved',
      Open: 'reopened',
    };
    finding.history.unshift({
      id: generateId('fh'),
      timestamp: now,
      action: actionMap[status],
      actorName: user.name,
      note: typeof note === 'string' && note.trim() ? note.trim() : `Status changed to ${status}.`,
    });

    // Recompute parent website posture counters
    const website = state.websites.find((w) => w.id === finding.websiteId && w.agencyId === agency.id);
    if (website) {
      const openSiteFindings = state.findings.filter(
        (f) => f.websiteId === website.id && f.agencyId === agency.id && f.status !== 'Resolved'
      );
      website.criticalCount = openSiteFindings.filter((f) => f.severity === 'Critical').length;
      website.highCount = openSiteFindings.filter((f) => f.severity === 'High').length;
      website.warningCount = openSiteFindings.filter(
        (f) => f.severity === 'Medium' || f.severity === 'Low'
      ).length;
      website.posture =
        website.criticalCount > 0 || website.highCount > 0
          ? 'Critical'
          : website.warningCount > 0
          ? 'Warning'
          : 'Healthy';
      website.updatedAt = now;
    }

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: `finding.${actionMap[status]}`,
      target: finding.title,
      details: `${finding.websiteName} — marked as ${status}.`,
    });

    await saveState();
    res.json({ finding });
  } catch {
    res.status(500).json({ error: 'Unable to update finding.' });
  }
});

app.post('/api/findings/:id/recheck', requireAuth, rateLimit('recheck_finding', 25, 10 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const { user, agency } = req.auth!;
    const finding = state.findings.find((f) => f.id === req.params.id && f.agencyId === agency.id);
    if (!finding) {
      return res.status(404).json({ error: 'Finding not found.' });
    }
    const scanRes = await executeWebsiteScan({
      websiteId: finding.websiteId,
      agencyId: agency.id,
      trigger: 'recheck',
      actorName: user.name,
      actorUserId: user.id,
    });
    const updatedFinding = state.findings.find((f) => f.id === finding.id && f.agencyId === agency.id);
    res.json({
      finding: updatedFinding,
      scan: scanRes.scan,
      website: scanRes.website,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Unable to recheck finding.' });
  }
});

// ---------- MONITORING ENGINE & QUEUE ----------

app.get('/api/monitoring', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const agencyId = req.auth!.agency.id;
  const scans = state.scans.filter((s) => s.agencyId === agencyId).slice(0, 60);
  const websites = state.websites.filter((w) => w.agencyId === agencyId);
  res.json({
    scans,
    websites,
    scheduler: {
      active: true,
      tickSeconds: 60,
      dueCount: websites.filter((w) => w.isActive && new Date(w.nextScanAt).getTime() <= Date.now()).length,
    },
  });
});

app.post('/api/monitoring/run-due', requireAuth, rateLimit('run_due', 10, 5 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const { user, agency } = req.auth!;
    const dueWebsites = state.websites
      .filter((w) => w.agencyId === agency.id && w.isActive && new Date(w.nextScanAt).getTime() <= Date.now())
      .slice(0, 5);

    const results = [];
    for (const site of dueWebsites) {
      const r = await executeWebsiteScan({
        websiteId: site.id,
        agencyId: agency.id,
        trigger: 'scheduled',
        actorName: user.name,
        actorUserId: user.id,
      });
      results.push(r.scan);
    }
    res.json({ executed: results.length, scans: results });
  } catch {
    res.status(500).json({ error: 'Unable to run due scans.' });
  }
});

// ---------- NOTIFICATIONS ----------

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const agencyId = req.auth!.agency.id;
  const notifications = state.notifications.filter((n) => n.agencyId === agencyId);
  const emailOutbox = state.emailOutbox.filter((e) => e.agencyId === agencyId).slice(0, 30);
  res.json({ notifications, emailOutbox });
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const ntf = state.notifications.find(
    (n) => n.id === req.params.id && n.agencyId === req.auth!.agency.id
  );
  if (!ntf) return res.status(404).json({ error: 'Notification not found.' });
  ntf.read = true;
  await saveState();
  res.json({ notification: ntf });
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthenticatedRequest, res) => {
  const state = loadState();
  for (const n of state.notifications) {
    if (n.agencyId === req.auth!.agency.id) {
      n.read = true;
    }
  }
  await saveState();
  res.json({ ok: true });
});

// ---------- REPORTS ----------

app.get('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const reports = state.reports.filter((r) => r.agencyId === req.auth!.agency.id);
  res.json({ reports });
});

app.post('/api/reports', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { websiteId, periodDays, whiteLabel } = req.body || {};
    const state = loadState();
    const { user, agency } = req.auth!;
    const plan = getPlanById(state.plans, agency.planId);

    const website = state.websites.find((w) => w.id === websiteId && w.agencyId === agency.id);
    if (!website) {
      return res.status(404).json({ error: 'Selected website was not found.' });
    }

    const days = Math.min(Math.max(Number(periodDays) || 30, 1), plan.historyDays);
    const periodEnd = new Date();
    const periodStart = new Date(periodEnd.getTime() - days * 24 * 60 * 60 * 1000);

    const useWhiteLabel = Boolean(whiteLabel) && plan.whiteLabelReports;
    const brandName = useWhiteLabel
      ? agency.whiteLabelBrandName?.trim() || agency.name
      : 'TEKORA Security Intelligence';

    const findingsSnapshot = state.findings.filter(
      (f) => f.websiteId === website.id && f.agencyId === agency.id
    );
    const scansInPeriod = state.scans
      .filter(
        (s) =>
          s.websiteId === website.id &&
          s.agencyId === agency.id &&
          new Date(s.startedAt).getTime() >= periodStart.getTime()
      )
      .slice(0, 25);

    const openOrReviewed = findingsSnapshot.filter((f) => f.status !== 'Resolved');

    const report: SecurityReport = {
      id: generateId('rpt'),
      agencyId: agency.id,
      websiteId: website.id,
      websiteName: website.name,
      websiteUrl: website.url,
      clientName: website.clientName,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      whiteLabel: useWhiteLabel,
      brandName,
      posture: website.posture,
      summary: {
        critical: openOrReviewed.filter((f) => f.severity === 'Critical').length,
        high: openOrReviewed.filter((f) => f.severity === 'High').length,
        medium: openOrReviewed.filter((f) => f.severity === 'Medium').length,
        low: openOrReviewed.filter((f) => f.severity === 'Low').length,
        informational: openOrReviewed.filter((f) => f.severity === 'Informational').length,
        scansInPeriod: scansInPeriod.length,
      },
      findingsSnapshot,
      scansSnapshot: scansInPeriod.map((s) => ({
        id: s.id,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
        status: s.status,
        posture: s.posture,
        durationMs: s.durationMs,
        httpStatusCode: s.httpStatusCode,
      })),
      createdBy: user.name,
      createdAt: new Date().toISOString(),
    };

    state.reports.unshift(report);
    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'report.generated',
      target: website.name,
      details: `Generated ${days}-day ${useWhiteLabel ? 'white-label ' : ''}security posture report.`,
    });
    await saveState();

    res.status(201).json({ report });
  } catch {
    res.status(500).json({ error: 'Unable to generate report.' });
  }
});

app.delete('/api/reports/:id', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const idx = state.reports.findIndex(
    (r) => r.id === req.params.id && r.agencyId === req.auth!.agency.id
  );
  if (idx === -1) return res.status(404).json({ error: 'Report not found.' });
  state.reports.splice(idx, 1);
  await saveState();
  res.json({ ok: true });
});

// ---------- TEAM & AUDIT LOGS ----------

app.get('/api/team', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const agencyId = req.auth!.agency.id;
  const members = state.memberships.filter((m) => m.agencyId === agencyId);
  const auditLogs = state.auditLogs.filter((a) => a.agencyId === agencyId).slice(0, 80);
  res.json({ members, auditLogs });
});

app.post('/api/team/invite', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { name, email, role } = req.body || {};
    const state = loadState();
    const { user, agency } = req.auth!;
    const plan = getPlanById(state.plans, agency.planId);

    const existingMembers = state.memberships.filter((m) => m.agencyId === agency.id);
    if (existingMembers.length >= plan.maxTeamMembers) {
      return res.status(403).json({
        error: `Your ${plan.name} plan supports up to ${plan.maxTeamMembers} team member(s). Upgrade to invite more.`,
      });
    }

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Member name is required.' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    const targetRole: Role = ['Owner', 'Admin', 'Member'].includes(role) ? role : 'Member';
    const normalizedEmail = email.trim().toLowerCase();

    if (existingMembers.some((m) => m.email.toLowerCase() === normalizedEmail)) {
      return res.status(409).json({ error: 'This email is already part of your agency.' });
    }

    const now = new Date().toISOString();
    const membership: AgencyMembership = {
      id: generateId('mem'),
      agencyId: agency.id,
      userId: generateId('inv_usr'),
      email: normalizedEmail,
      name: name.trim(),
      role: targetRole,
      status: 'invited',
      invitedAt: now,
    };

    state.memberships.push(membership);
    queueOutboxEmail(state, {
      agencyId: agency.id,
      to: normalizedEmail,
      subject: `You were invited to ${agency.name} on TEKORA`,
      preview: `${user.name} invited you as ${targetRole} to collaborate on website security monitoring.`,
      kind: 'team_invite',
      actionUrl: '/register',
    });

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'team.invited',
      target: normalizedEmail,
      details: `Invited ${name.trim()} with role ${targetRole}.`,
    });
    await saveState();
    res.status(201).json({ membership });
  } catch {
    res.status(500).json({ error: 'Unable to invite team member.' });
  }
});

app.patch('/api/team/:membershipId', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { role } = req.body || {};
    if (!['Owner', 'Admin', 'Member'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const state = loadState();
    const { user, agency } = req.auth!;
    const target = state.memberships.find(
      (m) => m.id === req.params.membershipId && m.agencyId === agency.id
    );
    if (!target) return res.status(404).json({ error: 'Member not found.' });

    if (target.role === 'Owner' && role !== 'Owner') {
      const owners = state.memberships.filter(
        (m) => m.agencyId === agency.id && m.role === 'Owner' && m.status === 'active'
      );
      if (owners.length <= 1) {
        return res.status(400).json({ error: 'Agency must retain at least one active Owner.' });
      }
    }

    target.role = role;
    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'team.role_changed',
      target: target.email,
      details: `Updated role to ${role}.`,
    });
    await saveState();
    res.json({ membership: target });
  } catch {
    res.status(500).json({ error: 'Unable to update member role.' });
  }
});

app.delete('/api/team/:membershipId', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const { user, agency } = req.auth!;
  const idx = state.memberships.findIndex(
    (m) => m.id === req.params.membershipId && m.agencyId === agency.id
  );
  if (idx === -1) return res.status(404).json({ error: 'Member not found.' });
  const target = state.memberships[idx];

  if (target.role === 'Owner') {
    const owners = state.memberships.filter(
      (m) => m.agencyId === agency.id && m.role === 'Owner' && m.status === 'active'
    );
    if (owners.length <= 1 && target.status === 'active') {
      return res.status(400).json({ error: 'Cannot remove the last active agency Owner.' });
    }
  }

  state.memberships.splice(idx, 1);
  addAuditLog(state, {
    agencyId: agency.id,
    actorUserId: user.id,
    actorName: user.name,
    action: 'team.removed',
    target: target.email,
    details: `Removed ${target.name} from agency team.`,
  });
  await saveState();
  res.json({ ok: true });
});

// ---------- SETTINGS & BILLING ----------

app.patch('/api/settings/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { name, currentPassword, newPassword } = req.body || {};
    const state = loadState();
    const user = state.users.find((u) => u.id === req.auth!.user.id)!;

    if (typeof name === 'string' && name.trim().length >= 2) {
      user.name = name.trim();
      for (const m of state.memberships) {
        if (m.userId === user.id) m.name = user.name;
      }
    }

    if (newPassword) {
      if (typeof newPassword !== 'string' || newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }
      if (!currentPassword || !verifyPassword(String(currentPassword), user.passwordHash)) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      user.passwordHash = hashPassword(newPassword);
    }

    await saveState();
    res.json({ user: toPublicUser(user) });
  } catch {
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

app.patch('/api/settings/agency', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const agency = state.agencies.find((a) => a.id === req.auth!.agency.id)!;
    const {
      name,
      website,
      contactEmail,
      country,
      whiteLabelBrandName,
      notificationPreferences,
      securityPreferences,
    } = req.body || {};

    if (typeof name === 'string' && name.trim().length >= 2) agency.name = name.trim();
    if (typeof website === 'string') agency.website = website.trim() || undefined;
    if (typeof contactEmail === 'string' && isValidEmail(contactEmail)) {
      agency.contactEmail = contactEmail.trim().toLowerCase();
    }
    if (typeof country === 'string') agency.country = country.trim() || undefined;
    if (typeof whiteLabelBrandName === 'string') {
      agency.whiteLabelBrandName = whiteLabelBrandName.trim() || undefined;
    }
    if (notificationPreferences && typeof notificationPreferences === 'object') {
      agency.notificationPreferences = {
        ...agency.notificationPreferences,
        ...notificationPreferences,
      };
    }
    if (securityPreferences && typeof securityPreferences === 'object') {
      agency.securityPreferences = {
        ...agency.securityPreferences,
        ...securityPreferences,
      };
    }

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.name,
      action: 'agency.settings_updated',
      target: agency.name,
      details: 'Updated agency profile or preferences.',
    });
    await saveState();
    res.json({ agency });
  } catch {
    res.status(500).json({ error: 'Unable to update agency settings.' });
  }
});

app.get('/api/settings/billing', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const invoices = state.invoices.filter((i) => i.agencyId === req.auth!.agency.id);
  res.json({ invoices });
});

app.post('/api/settings/subscription', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { planId, billingCycle } = req.body || {};
    const state = loadState();
    const agency = state.agencies.find((a) => a.id === req.auth!.agency.id)!;
    const targetPlan = state.plans.find((p) => p.id === (planId as PlanId));
    if (!targetPlan) {
      return res.status(400).json({ error: 'Selected plan does not exist.' });
    }
    if (targetPlan.locked && !req.auth!.user.isPlatformAdmin) {
      return res.status(403).json({
        error: `${targetPlan.name} package is currently locked by the TEKORA administrator.`,
      });
    }

    const cycle: BillingCycle = billingCycle === 'annual' ? 'annual' : 'monthly';
    const currentWebsiteCount = state.websites.filter((w) => w.agencyId === agency.id).length;
    if (currentWebsiteCount > targetPlan.maxWebsites) {
      return res.status(400).json({
        error: `Cannot switch to ${targetPlan.name} (${targetPlan.maxWebsites} websites max) while monitoring ${currentWebsiteCount} websites. Remove extra websites first.`,
      });
    }

    const currentMemberCount = state.memberships.filter((m) => m.agencyId === agency.id).length;
    if (currentMemberCount > targetPlan.maxTeamMembers) {
      return res.status(400).json({
        error: `Cannot switch to ${targetPlan.name} (${targetPlan.maxTeamMembers} team members max) with ${currentMemberCount} active/invited members.`,
      });
    }

    agency.planId = targetPlan.id;
    agency.billingCycle = cycle;
    agency.subscriptionStatus = 'active';

    const amountEtb =
      cycle === 'annual' ? targetPlan.annualMonthlyPriceEtb * 12 : targetPlan.monthlyPriceEtb;
    const invoice: BillingInvoice = {
      id: generateId('inv'),
      agencyId: agency.id,
      planId: targetPlan.id,
      planName: targetPlan.name,
      billingCycle: cycle,
      amountEtb,
      status: 'paid',
      issuedAt: new Date().toISOString(),
      periodLabel:
        cycle === 'annual'
          ? 'Annual Subscription (12 months)'
          : 'Monthly Subscription',
    };
    state.invoices.unshift(invoice);

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.name,
      action: 'subscription.changed',
      target: targetPlan.name,
      details: `Switched subscription to ${targetPlan.name} (${cycle}).`,
    });
    await saveState();
    res.json({ agency, plan: targetPlan, invoice });
  } catch {
    res.status(500).json({ error: 'Unable to update subscription.' });
  }
});

// Admin configuration for service packages, pricing, and lock state
app.put('/api/admin/plans', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { plans } = req.body || {};
    if (!Array.isArray(plans) || plans.length === 0) {
      return res.status(400).json({ error: 'Plans array is required.' });
    }
    const state = loadState();
    const sanitized: PlanConfig[] = state.plans.map((existing) => {
      const incoming = plans.find((p: any) => p.id === existing.id);
      if (!incoming) return existing;
      return {
        ...existing,
        name: typeof incoming.name === 'string' && incoming.name.trim() ? incoming.name.trim() : existing.name,
        monthlyPriceEtb: Math.max(0, Number(incoming.monthlyPriceEtb ?? existing.monthlyPriceEtb)),
        annualMonthlyPriceEtb: Math.max(0, Number(incoming.annualMonthlyPriceEtb ?? existing.annualMonthlyPriceEtb)),
        maxWebsites: Math.max(1, Number(incoming.maxWebsites ?? existing.maxWebsites)),
        maxTeamMembers: Math.max(1, Number(incoming.maxTeamMembers ?? existing.maxTeamMembers)),
        historyDays: Math.max(1, Number(incoming.historyDays ?? existing.historyDays)),
        whiteLabelReports:
          typeof incoming.whiteLabelReports === 'boolean'
            ? incoming.whiteLabelReports
            : existing.whiteLabelReports,
        locked:
          typeof incoming.locked === 'boolean'
            ? incoming.locked
            : Boolean(existing.locked),
      };
    });
    state.plans = sanitized;

    addAuditLog(state, {
      agencyId: req.auth!.agency.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.name,
      action: 'admin.pricing_updated',
      target: 'Service Packages',
      details: 'Updated service package pricing, limits, and lock configuration.',
    });
    await saveState();
    res.json({ plans: state.plans });
  } catch {
    res.status(500).json({ error: 'Unable to update plan configuration.' });
  }
});

app.post('/api/admin/plans/:id/toggle-lock', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const state = loadState();
    const target = state.plans.find((p) => p.id === id);
    if (!target) {
      return res.status(404).json({ error: 'Service package not found.' });
    }
    const nextLocked =
      typeof req.body?.locked === 'boolean' ? req.body.locked : !Boolean(target.locked);
    target.locked = nextLocked;

    addAuditLog(state, {
      agencyId: req.auth!.agency.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.name,
      action: nextLocked ? 'admin.package_locked' : 'admin.package_unlocked',
      target: target.name,
      details: `${nextLocked ? 'Locked' : 'Unlocked'} service & pricing package ${target.name}.`,
    });
    await saveState();
    res.json({ plan: target, plans: state.plans });
  } catch {
    res.status(500).json({ error: 'Unable to update package lock status.' });
  }
});

app.post('/api/admin/plans/lock-all', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const locked = Boolean(req.body?.locked);
    const state = loadState();
    state.plans = state.plans.map((p) => ({ ...p, locked }));

    addAuditLog(state, {
      agencyId: req.auth!.agency.id,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.name,
      action: locked ? 'admin.packages_locked_all' : 'admin.packages_unlocked_all',
      target: 'All Service Packages',
      details: `${locked ? 'Locked' : 'Unlocked'} all 3 service & pricing packages.`,
    });
    await saveState();
    res.json({ plans: state.plans });
  } catch {
    res.status(500).json({ error: 'Unable to update package lock states.' });
  }
});

// ---------- PROTECTED TEKORA ADMIN ROUTES (ASSESSMENTS, CUSTOMERS, CONTACTS) ----------

app.get('/api/admin/assessments', requireAuth, requirePlatformAdmin, (_req: AuthenticatedRequest, res) => {
  const state = loadState();
  res.json({
    requests: state.assessmentRequests,
    authorizations: state.authorizationRecords,
    customers: state.customers,
    companies: state.companies,
    websites: state.websites,
    reports: state.reports,
  });
});

app.get('/api/admin/assessments/:id', requireAuth, requirePlatformAdmin, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const request = state.assessmentRequests.find((r) => r.id === req.params.id);
  if (!request) {
    return res.status(404).json({ error: 'Assessment request not found.' });
  }
  const authorization = state.authorizationRecords.find((a) => a.id === request.authorizationRecordId) || null;
  const customer = state.customers.find((c) => c.id === request.customerId) || null;
  const company = state.companies.find((c) => c.id === request.companyId) || null;
  const website = request.websiteId ? state.websites.find((w) => w.id === request.websiteId) || null : null;
  const scans = website ? state.scans.filter((s) => s.websiteId === website.id).slice(0, 20) : [];
  const findings = website ? state.findings.filter((f) => f.websiteId === website.id) : [];
  const reports = state.reports.filter(
    (r) => request.reportIds.includes(r.id) || r.assessmentRequestId === request.id
  );

  res.json({
    request,
    authorization,
    customer,
    company,
    website,
    scans,
    findings,
    reports,
  });
});

app.patch('/api/admin/assessments/:id', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const { user, agency } = req.auth!;
    const request = state.assessmentRequests.find((r) => r.id === req.params.id);
    if (!request) {
      return res.status(404).json({ error: 'Assessment request not found.' });
    }
    const authRec = state.authorizationRecords.find((a) => a.id === request.authorizationRecordId);
    const {
      status,
      internalNote,
      progressLabel,
      progressStatus,
      progressNote,
      verifyAuthorization,
      verificationMethod,
      scopeNotes,
    } = req.body || {};

    const validStatuses: AssessmentRequestStatus[] = [
      'New',
      'Under Review',
      'Awaiting Authorization',
      'Approved',
      'In Progress',
      'Completed',
      'Rejected',
    ];
    const now = new Date().toISOString();

    if (typeof verifyAuthorization === 'boolean' && authRec) {
      authRec.scopeApproved = verifyAuthorization;
      if (verifyAuthorization) {
        authRec.verifiedByUserId = user.id;
        authRec.verifiedByName = user.name;
        authRec.verifiedAt = now;
        authRec.verificationMethod =
          typeof verificationMethod === 'string' && verificationMethod.trim()
            ? verificationMethod.trim()
            : 'Written / Signed Domain Owner Confirmation';
        if (typeof scopeNotes === 'string') {
          authRec.scopeNotes = scopeNotes.trim() || undefined;
        }
        request.progressLog.unshift({
          id: generateId('prg'),
          timestamp: now,
          actorName: user.name,
          label: 'Authorization & scope verified',
          status: 'completed',
          note: `${authRec.verificationMethod}${authRec.scopeNotes ? ` — ${authRec.scopeNotes}` : ''}`,
        });
      } else {
        authRec.verifiedByUserId = undefined;
        authRec.verifiedByName = undefined;
        authRec.verifiedAt = undefined;
      }
    }

    if (status) {
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid assessment request status.' });
      }
      if (
        ['Approved', 'In Progress', 'Completed'].includes(status) &&
        (!authRec || !authRec.scopeApproved)
      ) {
        return res.status(400).json({
          error: 'Confirm authorization and approve scope before setting status to Approved, In Progress, or Completed.',
        });
      }
      if (status !== request.status) {
        const previous = request.status;
        request.status = status;
        request.progressLog.unshift({
          id: generateId('prg'),
          timestamp: now,
          actorName: user.name,
          label: `Status changed: ${previous} -> ${status}`,
          status: status === 'Completed' ? 'completed' : status === 'Rejected' ? 'blocked' : 'in_progress',
        });
      }
    }

    if (typeof internalNote === 'string' && internalNote.trim()) {
      request.internalNotes.unshift({
        id: generateId('note'),
        authorUserId: user.id,
        authorName: user.name,
        content: internalNote.trim(),
        createdAt: now,
      });
    }

    if (typeof progressLabel === 'string' && progressLabel.trim()) {
      const pStatus = ['pending', 'in_progress', 'completed', 'blocked'].includes(progressStatus)
        ? progressStatus
        : 'completed';
      request.progressLog.unshift({
        id: generateId('prg'),
        timestamp: now,
        actorName: user.name,
        label: progressLabel.trim(),
        status: pStatus,
        note: typeof progressNote === 'string' && progressNote.trim() ? progressNote.trim() : undefined,
      });
    }

    request.updatedAt = now;

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'assessment.updated',
      target: `${request.referenceCode} (${request.companyName})`,
      details: `Updated status to ${request.status}${internalNote ? '; added internal note' : ''}.`,
    });

    await saveState();
    res.json({ request, authorization: authRec || null });
  } catch (err) {
    console.error('Update assessment error:', err);
    res.status(500).json({ error: 'Unable to update assessment request.' });
  }
});

app.post('/api/admin/assessments/:id/scan', requireAuth, requirePlatformAdmin, rateLimit('admin_assessment_scan', 20, 10 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const { user, agency } = req.auth!;
    const request = state.assessmentRequests.find((r) => r.id === req.params.id);
    if (!request) {
      return res.status(404).json({ error: 'Assessment request not found.' });
    }
    const authRec = state.authorizationRecords.find((a) => a.id === request.authorizationRecordId);
    if (!authRec || !authRec.scopeApproved) {
      return res.status(403).json({
        error: 'Authorization and assessment scope must be verified by an administrator before running any checks.',
      });
    }
    if (!['Approved', 'In Progress', 'Completed'].includes(request.status)) {
      return res.status(403).json({
        error: 'Request status must be Approved or In Progress before running passive security checks.',
      });
    }

    const validated = validatePublicUrl(request.normalizedUrl);
    const now = new Date().toISOString();

    let website = request.websiteId
      ? state.websites.find((w) => w.id === request.websiteId)
      : state.websites.find((w) => w.url.toLowerCase() === request.normalizedUrl && w.agencyId === agency.id);

    if (!website) {
      website = {
        id: generateId('web'),
        agencyId: agency.id,
        name: `${request.companyName} (${validated.hostname})`,
        url: request.normalizedUrl,
        hostname: validated.hostname.toLowerCase(),
        clientName: request.companyName,
        frequency: 'weekly',
        authorizedByUserId: user.id,
        authorizedConfirmedAt: authRec.verifiedAt || now,
        posture: 'Pending',
        nextScanAt: computeNextScanAt('weekly'),
        criticalCount: 0,
        highCount: 0,
        warningCount: 0,
        passedCount: 0,
        isActive: false, // Assessment sites stay on manual/controlled assessment unless enrolled in ongoing monitoring
        createdAt: now,
        updatedAt: now,
      };
      state.websites.unshift(website);
    }

    request.websiteId = website.id;
    if (request.status === 'Approved') {
      request.status = 'In Progress';
    }
    await saveState();

    const scanRes = await executeWebsiteScan({
      websiteId: website.id,
      agencyId: agency.id,
      trigger: 'manual',
      actorName: user.name,
      actorUserId: user.id,
      assessmentRequestId: request.id,
    });

    const freshState = loadState();
    const freshRequest = freshState.assessmentRequests.find((r) => r.id === request.id)!;
    freshRequest.latestScanId = scanRes.scan.id;
    freshRequest.updatedAt = new Date().toISOString();
    freshRequest.progressLog.unshift({
      id: generateId('prg'),
      timestamp: freshRequest.updatedAt,
      actorName: user.name,
      label: `Authorized passive assessment scan ${scanRes.scan.status}`,
      status: scanRes.scan.status === 'completed' ? 'completed' : 'blocked',
      note:
        scanRes.scan.status === 'completed'
          ? `Posture: ${scanRes.scan.posture} · Created ${scanRes.scan.findingsCreated} finding(s)`
          : scanRes.scan.errorMessage,
    });

    await saveState();
    const findings = freshState.findings.filter((f) => f.websiteId === website!.id);
    res.json({
      request: freshRequest,
      website: scanRes.website,
      scan: scanRes.scan,
      findings,
    });
  } catch (err: any) {
    console.error('Admin assessment scan error:', err);
    res.status(500).json({ error: err?.message || 'Unable to execute authorized assessment scan.' });
  }
});

async function createOrReuseAssessmentReport(params: {
  requestId: string;
  actorUser: User;
  actorAgency: Agency;
  executiveSummaryOverride?: string;
  scopeNotesOverride?: string;
  forceNew?: boolean;
  reuseLatestOverrides?: boolean;
}) {
  const state = loadState();
  const request = state.assessmentRequests.find((r) => r.id === params.requestId);
  if (!request) {
    return { statusCode: 404 as const, error: 'Assessment request not found.' };
  }
  if (!request.websiteId) {
    return {
      statusCode: 400 as const,
      error: 'Run an authorized passive assessment scan before generating a report.',
    };
  }
  const website = state.websites.find((w) => w.id === request.websiteId);
  if (!website) {
    return { statusCode: 404 as const, error: 'Linked website record not found.' };
  }
  const authRec = state.authorizationRecords.find((a) => a.id === request.authorizationRecordId);
  const scans = state.scans.filter((s) => s.websiteId === website.id).slice(0, 20);
  const latestScan = scans[0];
  if (!latestScan || latestScan.status !== 'completed') {
    return {
      statusCode: 400 as const,
      error: 'A completed assessment scan is required before generating an official report.',
    };
  }

  const findingsSnapshot = state.findings.filter((f) => f.websiteId === website.id);
  const openOrReviewed = findingsSnapshot.filter((f) => f.status !== 'Resolved');

  const execOverride =
    typeof params.executiveSummaryOverride === 'string' && params.executiveSummaryOverride.trim()
      ? params.executiveSummaryOverride.trim()
      : undefined;
  const scopeOverride =
    typeof params.scopeNotesOverride === 'string' && params.scopeNotesOverride.trim()
      ? params.scopeNotesOverride.trim()
      : undefined;

  const existingReports = state.reports.filter(
    (r) => request.reportIds.includes(r.id) || r.assessmentRequestId === request.id
  );

  const coreFingerprint = computeReportFingerprint({
    scanId: latestScan.id,
    posture: website.posture,
    findings: findingsSnapshot,
    scopeNotes: authRec?.scopeNotes || '',
    requestStatus: request.status,
  });

  const fingerprint = computeReportFingerprint({
    scanId: latestScan.id,
    posture: website.posture,
    findings: findingsSnapshot,
    executiveSummary: execOverride,
    scopeNotes: scopeOverride ?? authRec?.scopeNotes ?? '',
    requestStatus: request.status,
  });

  // Reuse latest existing report if assessment data has not changed and PDF file is saved on disk
  if (!params.forceNew && existingReports.length > 0) {
    const latestReport = existingReports[0];
    const hasCustomInputs = Boolean(execOverride || scopeOverride);
    const sameReport =
      latestReport.dataFingerprint === fingerprint ||
      (!hasCustomInputs && Boolean(params.reuseLatestOverrides) && latestReport.coreFingerprint === coreFingerprint);
    if (sameReport) {
      if (!reportPdfExists(latestReport.pdfFileName) || latestReport.templateVersion !== REPORT_TEMPLATE_VERSION) {
        const buf = generateSecurityAssessmentPdfBuffer({
          report: latestReport,
          request,
          latestScan,
        });
        latestReport.pdfFileName = saveReportPdfToDisk(latestReport.id, buf);
        latestReport.templateVersion = REPORT_TEMPLATE_VERSION;
        await saveState();
      }
      return { statusCode: 200 as const, report: latestReport, request, reused: true };
    }
  }

  let passed = 0;
  let failed = 0;
  let inconclusive = 0;
  let notApplicable = 0;
  for (const cat of latestScan.categories) {
    for (const item of cat.items) {
      if (item.status === 'pass') passed++;
      else if (item.status === 'fail' || item.status === 'warning') failed++;
      else if (item.status === 'inconclusive') inconclusive++;
      else if (item.status === 'not_applicable') notApplicable++;
    }
  }

  const now = new Date().toISOString();
  const nextVersion = existingReports.length + 1;
  const { availabilitySummary, tlsSummary } = buildAvailabilityAndTlsSummaries(latestScan);

  const defaultExecSummary = `TEKORA conducted an authorized passive external security assessment for ${request.companyName} (${request.normalizedUrl}) under reference ${request.referenceCode}. The target achieved an observed posture of ${website.posture}, with ${openOrReviewed.length} active observation(s) identified across HTTPS/TLS configuration, HTTP security headers, DNS security records, public exposure paths, and cookie security attributes.`;

  const defaultScope = `Passive, non-intrusive external security inspection of ${request.normalizedUrl} authorized by ${request.contactName} (${request.email}) and verified via ${authRec?.verificationMethod || 'signed authorization confirmation'}.${authRec?.scopeNotes ? ` Notes: ${authRec.scopeNotes}` : ''}`;

  const reportId = generateId('rpt');
  const report: SecurityReport = {
    id: reportId,
    agencyId: params.actorAgency.id,
    websiteId: website.id,
    websiteName: request.companyName,
    websiteUrl: request.normalizedUrl,
    clientName: request.contactName,
    businessType: request.businessType,
    contactEmail: request.email,
    contactPhone: request.phone,
    assessmentRequestId: request.id,
    assessmentRef: request.referenceCode,
    scanId: latestScan.id,
    version: nextVersion,
    templateVersion: REPORT_TEMPLATE_VERSION,
    dataFingerprint: fingerprint,
    coreFingerprint,
    availabilitySummary,
    tlsSummary,
    categoriesSnapshot: latestScan.categories,
    periodStart: request.createdAt,
    periodEnd: now,
    whiteLabel: false,
    brandName: 'TEKORA Security Assessment & Monitoring (Ethiopia)',
    posture: website.posture,
    executiveSummary: execOverride || defaultExecSummary,
    scopeNotes: scopeOverride || defaultScope,
    methodology:
      'Non-destructive passive external assessment covering HTTPS transport, TLS X.509 trust and expiration, HTTP security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy), DNS SPF/DMARC/CAA records, sensitive file/directory exposure checks, and cookie security attributes.',
    limitations:
      'Scope & Limitations: This assessment reflects strictly passive, non-intrusive external observations made at the time of inspection. It does not include authenticated testing, source-code audit, internal network testing, brute-force attacks, or intrusive exploitation. A passive external assessment does not guarantee that a website is completely secure and does not replace a full penetration test or formal security certification.',
    checkBreakdown: { passed, failed, inconclusive, notApplicable },
    summary: {
      critical: openOrReviewed.filter((f) => f.severity === 'Critical').length,
      high: openOrReviewed.filter((f) => f.severity === 'High').length,
      medium: openOrReviewed.filter((f) => f.severity === 'Medium').length,
      low: openOrReviewed.filter((f) => f.severity === 'Low').length,
      informational: openOrReviewed.filter((f) => f.severity === 'Informational').length,
      scansInPeriod: scans.length,
    },
    findingsSnapshot,
    scansSnapshot: scans.map((s) => ({
      id: s.id,
      startedAt: s.startedAt,
      completedAt: s.completedAt,
      status: s.status,
      posture: s.posture,
      durationMs: s.durationMs,
      httpStatusCode: s.httpStatusCode,
    })),
    createdBy: params.actorUser.name,
    createdAt: now,
  };

  // Generate PDF buffer on server and store securely on disk
  const pdfBuffer = generateSecurityAssessmentPdfBuffer({
    report,
    request,
    latestScan,
  });
  report.pdfFileName = saveReportPdfToDisk(report.id, pdfBuffer);

  // Preserve previous report versions by prepending new version
  state.reports.unshift(report);
  request.reportIds.unshift(report.id);
  request.updatedAt = now;
  request.progressLog.unshift({
    id: generateId('prg'),
    timestamp: now,
    actorName: params.actorUser.name,
    label: `Generated Security Assessment Report v${nextVersion} (${report.id})`,
    status: 'completed',
  });

  addAuditLog(state, {
    agencyId: params.actorAgency.id,
    actorUserId: params.actorUser.id,
    actorName: params.actorUser.name,
    action: 'assessment.report_generated',
    target: `${request.referenceCode} (${request.companyName})`,
    details: `Generated assessment report ${report.id} (v${nextVersion}).`,
  });

  await saveState();
  return { statusCode: 201 as const, report, request, reused: false };
}

function sendPdfDownload(
  res: express.Response,
  pdfBuffer: Buffer,
  report: SecurityReport
) {
  const safeBase = report.websiteName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'website';
  const ver = report.version ? `-v${report.version}` : '';
  const ref = report.assessmentRef ? `${report.assessmentRef.toLowerCase()}-` : '';
  const fileName = `tekora-${ref}${safeBase}${ver}-security-report.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Tekora-Report-Id', report.id);
  res.setHeader('X-Tekora-Report-Version', String(report.version ?? 1));
  res.send(pdfBuffer);
}

app.post('/api/admin/assessments/:id/report', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { user, agency } = req.auth!;
    const { executiveSummary, scopeNotes, force } = req.body || {};
    const result = await createOrReuseAssessmentReport({
      requestId: req.params.id,
      actorUser: user,
      actorAgency: agency,
      executiveSummaryOverride: executiveSummary,
      scopeNotesOverride: scopeNotes,
      forceNew: force === true,
    });
    if ('error' in result) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    res.status(result.statusCode).json({
      report: result.report,
      request: result.request,
      reused: result.reused,
    });
  } catch (err) {
    console.error('Assessment report generation error:', err);
    res.status(500).json({ error: 'Unable to generate assessment report.' });
  }
});

app.get('/api/admin/assessments/:id/report/download', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { user, agency } = req.auth!;
    const result = await createOrReuseAssessmentReport({
      requestId: req.params.id,
      actorUser: user,
      actorAgency: agency,
      reuseLatestOverrides: true,
    });
    if ('error' in result) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    const report = result.report;
    let pdfBuffer: Buffer;
    if (report.pdfFileName && reportPdfExists(report.pdfFileName) && report.templateVersion === REPORT_TEMPLATE_VERSION) {
      pdfBuffer = readReportPdfFromDisk(report.pdfFileName);
    } else {
      const state = loadState();
      const latestScan = report.scanId
        ? state.scans.find((s) => s.id === report.scanId) || null
        : state.scans.find((s) => s.websiteId === report.websiteId && s.status === 'completed') || null;
      pdfBuffer = generateSecurityAssessmentPdfBuffer({
        report,
        request: result.request,
        latestScan,
      });
      report.pdfFileName = saveReportPdfToDisk(report.id, pdfBuffer);
      report.templateVersion = REPORT_TEMPLATE_VERSION;
      await saveState();
    }
    sendPdfDownload(res, pdfBuffer, report);
  } catch (err) {
    console.error('Assessment PDF download error:', err);
    res.status(500).json({ error: 'Unable to download assessment PDF report.' });
  }
});

app.get('/api/admin/reports/:reportId/pdf', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const report = state.reports.find((r) => r.id === req.params.reportId);
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }
    let pdfBuffer: Buffer;
    if (report.pdfFileName && reportPdfExists(report.pdfFileName) && report.templateVersion === REPORT_TEMPLATE_VERSION) {
      pdfBuffer = readReportPdfFromDisk(report.pdfFileName);
    } else {
      const request = report.assessmentRequestId
        ? state.assessmentRequests.find((r) => r.id === report.assessmentRequestId) || null
        : null;
      const latestScan = report.scanId
        ? state.scans.find((s) => s.id === report.scanId) || null
        : state.scans.find((s) => s.websiteId === report.websiteId && s.status === 'completed') || null;
      pdfBuffer = generateSecurityAssessmentPdfBuffer({
        report,
        request,
        latestScan,
      });
      report.pdfFileName = saveReportPdfToDisk(report.id, pdfBuffer);
      report.templateVersion = REPORT_TEMPLATE_VERSION;
      await saveState();
    }
    sendPdfDownload(res, pdfBuffer, report);
  } catch (err) {
    console.error('Admin report PDF download error:', err);
    res.status(500).json({ error: 'Unable to download report PDF.' });
  }
});

app.get('/api/admin/customers', requireAuth, requirePlatformAdmin, (_req: AuthenticatedRequest, res) => {
  const state = loadState();
  res.json({
    customers: state.customers,
    companies: state.companies,
    requests: state.assessmentRequests,
  });
});

app.patch('/api/admin/customers/:id', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const customer = state.customers.find((c) => c.id === req.params.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found.' });
  }
  const { contactName, phone, notes } = req.body || {};
  if (typeof contactName === 'string' && contactName.trim().length >= 2) {
    customer.contactName = contactName.trim();
  }
  if (typeof phone === 'string' && phone.trim().length >= 6) {
    customer.phone = phone.trim();
  }
  if (typeof notes === 'string') {
    customer.notes = notes.trim() || undefined;
  }
  customer.updatedAt = new Date().toISOString();
  await saveState();
  res.json({ customer });
});

app.get('/api/admin/contacts', requireAuth, requirePlatformAdmin, (_req: AuthenticatedRequest, res) => {
  const state = loadState();
  res.json({ contacts: state.contactSubmissions });
});

app.patch('/api/admin/contacts/:id', requireAuth, requirePlatformAdmin, async (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const contact = state.contactSubmissions.find((c) => c.id === req.params.id);
  if (!contact) {
    return res.status(404).json({ error: 'Contact submission not found.' });
  }
  const { status, internalNotes } = req.body || {};
  if (status && ['New', 'Reviewed', 'Replied'].includes(status)) {
    contact.status = status;
  }
  if (typeof internalNotes === 'string') {
    contact.internalNotes = internalNotes.trim() || undefined;
  }
  contact.updatedAt = new Date().toISOString();
  await saveState();
  res.json({ contact });
});

registerOneTimeScanRoutes(app);

// ---------- DEEP AUDIT ROUTES (RULES, RLS & DEPENDENCIES) ----------

app.get('/api/deep-audits', requireAuth, (req: AuthenticatedRequest, res) => {
  const state = loadState();
  const audits = state.deepAudits
    .filter((a) => a.agencyId === req.auth!.agency.id)
    .slice(0, 50);
  res.json({ audits });
});

app.post('/api/deep-audits/analyze', requireAuth, rateLimit('deep_audit_analyze', 25, 10 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
  try {
    const { kind, targetLabel, content } = req.body || {};
    const validKinds: DeepAuditKind[] = ['firestore_rules', 'supabase_rls', 'package_json'];
    if (!validKinds.includes(kind)) {
      return res.status(400).json({ error: 'Invalid audit type. Choose Firestore rules, Supabase RLS SQL, or package.json.' });
    }
    if (!content || typeof content !== 'string' || content.trim().length < 10) {
      return res.status(400).json({ error: 'Please paste or upload file content to audit (minimum 10 characters).' });
    }
    if (content.length > 200_000) {
      return res.status(400).json({ error: 'Submitted content exceeds the 200 KB analysis limit.' });
    }

    const defaultLabelMap: Record<DeepAuditKind, string> = {
      firestore_rules: 'firestore.rules',
      supabase_rls: 'supabase-rls.sql',
      package_json: 'package.json',
    };
    const label =
      typeof targetLabel === 'string' && targetLabel.trim().length >= 2
        ? targetLabel.trim().slice(0, 100)
        : defaultLabelMap[kind as DeepAuditKind];

    const result = await runDeepAuditAnalysis(kind, content);
    const state = loadState();
    const { user, agency } = req.auth!;

    const audit: DeepAuditRecord = {
      id: generateId('dau'),
      agencyId: agency.id,
      createdByUserId: user.id,
      createdByName: user.name,
      kind,
      targetLabel: label,
      posture: result.posture,
      summary: result.summary,
      findings: result.findings,
      passedNotes: result.passedNotes,
      dependencyStats: result.dependencyStats,
      createdAt: new Date().toISOString(),
    };

    state.deepAudits.unshift(audit);
    if (state.deepAudits.length > 300) {
      state.deepAudits = state.deepAudits.slice(0, 300);
    }

    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'deep_audit.executed',
      target: `${label} (${kind})`,
      details: `Completed Deep Audit: posture ${audit.posture}, ${audit.findings.length} finding(s).`,
    });

    await saveState();
    res.status(201).json({ audit });
  } catch (err: any) {
    if (err?.message && /Invalid JSON|No dependencies|package\.json/i.test(err.message)) {
      return res.status(400).json({ error: err.message });
    }
    console.error('Deep audit error:', err);
    res.status(500).json({ error: 'Unable to run deep audit analysis.' });
  }
});

app.delete('/api/deep-audits/:id', requireAuth, requireRole(['Owner', 'Admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const state = loadState();
    const { user, agency } = req.auth!;
    const idx = state.deepAudits.findIndex(
      (a) => a.id === req.params.id && a.agencyId === agency.id
    );
    if (idx === -1) {
      return res.status(404).json({ error: 'Deep audit record not found.' });
    }
    const [removed] = state.deepAudits.splice(idx, 1);
    addAuditLog(state, {
      agencyId: agency.id,
      actorUserId: user.id,
      actorName: user.name,
      action: 'deep_audit.deleted',
      target: removed.targetLabel,
      details: `Removed deep audit record ${removed.id}.`,
    });
    await saveState();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Unable to delete deep audit record.' });
  }
});

// ---------- BACKGROUND SCHEDULED MONITOR WORKER & SERVER STARTUP ----------

async function startServer() {
  await initStore();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TEKORA server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  let schedulerBusy = false;
  setInterval(async () => {
    if (schedulerBusy) return;
    schedulerBusy = true;
    try {
      const state = await ensureStoreLoaded();
      const now = Date.now();
      const due = state.websites
        .filter((w) => w.isActive && new Date(w.nextScanAt).getTime() <= now)
        .slice(0, 3);
      for (const site of due) {
        await executeWebsiteScan({
          websiteId: site.id,
          agencyId: site.agencyId,
          trigger: 'scheduled',
          actorName: 'Scheduled Monitor',
        });
      }
    } catch (err) {
      console.error('Background scheduler tick error:', err);
    } finally {
      schedulerBusy = false;
    }
  }, 60_000);

  startServer();
}

export { app };
export default app;
