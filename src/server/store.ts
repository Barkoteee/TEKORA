import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  Agency,
  AgencyMembership,
  AssessmentRequest,
  AuditLogEntry,
  AuthorizationRecord,
  BillingInvoice,
  Company,
  ContactSubmission,
  Customer,
  DeepAuditRecord,
  EmailOutboxEntry,
  Finding,
  NotificationItem,
  OneTimeScan,
  OneTimeScanOrder,
  PlanConfig,
  ScanResult,
  SecurityReport,
  User,
  Website,
} from '../shared/types.ts';
import { DEFAULT_PLANS, normalizePlanId } from '../shared/plans.ts';

export interface DatabaseState {
  users: User[];
  agencies: Agency[];
  memberships: AgencyMembership[];
  websites: Website[];
  scans: ScanResult[];
  findings: Finding[];
  notifications: NotificationItem[];
  reports: SecurityReport[];
  invoices: BillingInvoice[];
  auditLogs: AuditLogEntry[];
  emailOutbox: EmailOutboxEntry[];
  plans: PlanConfig[];
  revokedTokens: { tokenHash: string; expiresAt: number }[];
  companies: Company[];
  customers: Customer[];
  assessmentRequests: AssessmentRequest[];
  authorizationRecords: AuthorizationRecord[];
  contactSubmissions: ContactSubmission[];
  oneTimeScans: OneTimeScan[];
  oneTimeScanOrders: OneTimeScanOrder[];
  deepAudits: DeepAuditRecord[];
}

const COLLECTION_KEYS: (keyof DatabaseState)[] = [
  'users',
  'agencies',
  'memberships',
  'websites',
  'scans',
  'findings',
  'notifications',
  'reports',
  'invoices',
  'auditLogs',
  'emailOutbox',
  'plans',
  'revokedTokens',
  'companies',
  'customers',
  'assessmentRequests',
  'authorizationRecords',
  'contactSubmissions',
  'oneTimeScans',
  'oneTimeScanOrders',
  'deepAudits',
];

const SUPABASE_TABLE = 'tekora_collections';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'tekora-db.json');

function createInitialState(): DatabaseState {
  return {
    users: [],
    agencies: [],
    memberships: [],
    websites: [],
    scans: [],
    findings: [],
    notifications: [],
    reports: [],
    invoices: [],
    auditLogs: [],
    emailOutbox: [],
    plans: DEFAULT_PLANS.map((p) => ({ ...p, features: [...p.features], allowedFrequencies: [...p.allowedFrequencies] })),
    revokedTokens: [],
    companies: [],
    customers: [],
    assessmentRequests: [],
    authorizationRecords: [],
    contactSubmissions: [],
    oneTimeScans: [],
    oneTimeScanOrders: [],
    deepAudits: [],
  };
}

let cachedState: DatabaseState | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let writeInFlight = 0;

let supabaseClient: SupabaseClient | null = null;
let supabaseConfigKey = '';
let supabaseHydrated = false;
let supabaseTableMissing = false;
let warnedTableMissing = false;
let lastTableCheckAt = 0;
let lastSupabaseSyncAt = 0;
let lastSupabaseError: string | null = null;
let loadPromise: Promise<DatabaseState> | null = null;
const collectionDigests = new Map<keyof DatabaseState, string>();

function stripWrappingQuotes(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  let url = stripWrappingQuotes(process.env.SUPABASE_URL);
  const serviceRoleKey = stripWrappingQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceRoleKey) {
    if (url && !serviceRoleKey) lastSupabaseError = 'SUPABASE_SERVICE_ROLE_KEY is missing or empty.';
    else if (!url && serviceRoleKey) lastSupabaseError = 'SUPABASE_URL is missing or empty.';
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      lastSupabaseError = `SUPABASE_URL has unsupported protocol (${parsed.protocol}); expected https://`;
      return null;
    }
    if (parsed.hostname === 'supabase.com') {
      const match = parsed.pathname.match(/^\/dashboard\/project\/([a-z0-9]{10,40})(?:\/|$)/i);
      if (match) {
        url = `https://${match[1]}.supabase.co`;
      } else {
        lastSupabaseError = 'SUPABASE_URL appears to be a Supabase Dashboard URL instead of the Project API URL (https://<project-ref>.supabase.co).';
        return null;
      }
    } else {
      url = parsed.origin;
    }
  } catch {
    lastSupabaseError = 'SUPABASE_URL is not a valid URL.';
    return null;
  }
  return { url, serviceRoleKey };
}

function detectSupabaseKeyKind(key: string): string {
  if (!key) return 'missing';
  if (key.startsWith('sb_secret_')) return 'sb_secret';
  if (key.startsWith('sb_publishable_')) return 'sb_publishable';
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: string };
      if (payload?.role) return `jwt_${payload.role}`;
    } catch {
      // ignore non-JWT key
    }
  }
  return 'unknown';
}

export function getStoreHealthStatus() {
  const rawUrl = stripWrappingQuotes(process.env.SUPABASE_URL);
  const rawKey = stripWrappingQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const cfg = getSupabaseConfig();
  return {
    mode: cfg ? (supabaseHydrated ? 'supabase' : supabaseTableMissing ? 'supabase_pending_table' : 'supabase_error') : 'local',
    hasUrl: Boolean(rawUrl),
    hasServiceRoleKey: Boolean(rawKey),
    keyType: detectSupabaseKeyKind(rawKey),
    urlFormatValid: Boolean(cfg),
    hydrated: supabaseHydrated,
    tableMissing: supabaseTableMissing,
    lastError: lastSupabaseError,
  };
}

function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const key = `${cfg.url}|${cfg.serviceRoleKey.length}`;
  if (!supabaseClient || supabaseConfigKey !== key) {
    supabaseClient = createClient(cfg.url, cfg.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    supabaseConfigKey = key;
  }
  return supabaseClient;
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  const msg = error.message || '';
  return /tekora_collections/i.test(msg) && (/does not exist/i.test(msg) || /schema cache/i.test(msg));
}

function normalizeState(parsed: Partial<DatabaseState>): { state: DatabaseState; needsPlanUpgrade: boolean } {
  const base = createInitialState();

  const essentialStored = Array.isArray(parsed.plans)
    ? parsed.plans.find((p: any) => p.id === 'essential')
    : null;
  const hasCurrentEtbPlans =
    Array.isArray(parsed.plans) &&
    parsed.plans.length === 3 &&
    parsed.plans.every(
      (p: any) =>
        typeof p.monthlyPriceEtb === 'number' &&
        ['essential', 'business', 'agency_enterprise'].includes(p.id)
    ) &&
    typeof essentialStored?.monthlyPriceEtb === 'number' &&
    essentialStored.monthlyPriceEtb >= 7500;

  const migratedAgencies = Array.isArray(parsed.agencies)
    ? parsed.agencies.map((a: any) => ({
        ...a,
        planId: normalizePlanId(a.planId),
      }))
    : base.agencies;

  const migratedInvoices = Array.isArray(parsed.invoices)
    ? parsed.invoices.map((inv: any) => ({
        ...inv,
        planId: normalizePlanId(inv.planId),
        amountEtb: typeof inv.amountEtb === 'number' ? inv.amountEtb : Number(inv.amountUsd || 0),
      }))
    : base.invoices;

  const state: DatabaseState = {
    ...base,
    ...parsed,
    users: Array.isArray(parsed.users) ? parsed.users : [],
    agencies: migratedAgencies,
    memberships: Array.isArray(parsed.memberships) ? parsed.memberships : [],
    websites: Array.isArray(parsed.websites) ? parsed.websites : [],
    scans: Array.isArray(parsed.scans) ? parsed.scans : [],
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    invoices: migratedInvoices,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    emailOutbox: Array.isArray(parsed.emailOutbox) ? parsed.emailOutbox : [],
    plans: hasCurrentEtbPlans
      ? (parsed.plans as PlanConfig[]).map((p) => ({ ...p, locked: Boolean(p.locked) }))
      : base.plans,
    revokedTokens: Array.isArray(parsed.revokedTokens)
      ? parsed.revokedTokens.filter((t) => t.expiresAt > Date.now())
      : [],
    companies: Array.isArray(parsed.companies) ? parsed.companies : [],
    customers: Array.isArray(parsed.customers) ? parsed.customers : [],
    assessmentRequests: Array.isArray(parsed.assessmentRequests) ? parsed.assessmentRequests : [],
    authorizationRecords: Array.isArray(parsed.authorizationRecords) ? parsed.authorizationRecords : [],
    contactSubmissions: Array.isArray(parsed.contactSubmissions) ? parsed.contactSubmissions : [],
    oneTimeScans: Array.isArray(parsed.oneTimeScans) ? parsed.oneTimeScans : [],
    oneTimeScanOrders: Array.isArray(parsed.oneTimeScanOrders) ? parsed.oneTimeScanOrders : [],
    deepAudits: Array.isArray(parsed.deepAudits) ? parsed.deepAudits : [],
  };

  return { state, needsPlanUpgrade: !hasCurrentEtbPlans };
}

function digestCollection(items: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(items ?? [])).digest('hex');
}

function recordCollectionDigests(state: DatabaseState, keys: (keyof DatabaseState)[] = COLLECTION_KEYS) {
  for (const key of keys) {
    collectionDigests.set(key, digestCollection(state[key]));
  }
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readLocalStateFile(): { state: DatabaseState; needsPlanUpgrade: boolean; existed: boolean } {
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const normalized = normalizeState(parsed);
      return { ...normalized, existed: true };
    } catch (err) {
      console.error('Failed to parse persisted local store, initializing fresh state:', err);
    }
  }
  return { state: createInitialState(), needsPlanUpgrade: false, existed: false };
}

function persistLocalSync(state: DatabaseState) {
  try {
    ensureDataDir();
    const tmpFile = `${DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    // On read-only serverless filesystems, ignore local disk fallback write failures
    if ((err as NodeJS.ErrnoException)?.code !== 'EROFS') {
      console.error('Failed to write local store backup:', err);
    }
  }
}

async function upsertCollectionsToSupabase(
  client: SupabaseClient,
  state: DatabaseState,
  keys: (keyof DatabaseState)[]
): Promise<boolean> {
  if (keys.length === 0) return true;
  const now = new Date().toISOString();
  const rows = keys.map((key) => ({
    collection_name: key,
    items: state[key],
    updated_at: now,
  }));
  const { error } = await client
    .from(SUPABASE_TABLE)
    .upsert(rows, { onConflict: 'collection_name' });

  if (error) {
    lastSupabaseError = `${error.code || 'WRITE_ERR'}: ${error.message}`;
    if (isMissingTableError(error)) {
      supabaseTableMissing = true;
      if (!warnedTableMissing) {
        warnedTableMissing = true;
        console.warn('[store] Supabase table public.tekora_collections is not initialized yet; using local fallback until created.');
      }
      return false;
    }
    throw new Error(`Supabase write failed: ${error.message}`);
  }

  lastSupabaseError = null;
  supabaseTableMissing = false;
  warnedTableMissing = false;
  lastSupabaseSyncAt = Date.now();
  recordCollectionDigests(state, keys);
  return true;
}

async function hydrateFromSupabase(client: SupabaseClient): Promise<DatabaseState> {
  lastTableCheckAt = Date.now();
  const { data, error } = await client
    .from(SUPABASE_TABLE)
    .select('collection_name, items');

  if (error) {
    lastSupabaseError = `${error.code || 'READ_ERR'}: ${error.message}`;
    if (isMissingTableError(error)) {
      supabaseTableMissing = true;
      if (!warnedTableMissing) {
        warnedTableMissing = true;
        console.warn('[store] Supabase table public.tekora_collections is not initialized yet; using local fallback until created.');
      }
      return loadState();
    }
    throw new Error(`Supabase read failed: ${error.message}`);
  }

  lastSupabaseError = null;
  supabaseTableMissing = false;
  warnedTableMissing = false;

  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) {
    const seedSource = cachedState
      ? { state: cachedState, needsPlanUpgrade: false }
      : readLocalStateFile();
    cachedState = seedSource.state;
    const seeded = await upsertCollectionsToSupabase(client, cachedState, COLLECTION_KEYS);
    supabaseHydrated = seeded;
    if (seeded) {
      lastSupabaseSyncAt = Date.now();
    }
    return cachedState;
  }

  const parsed: Partial<DatabaseState> = {};
  const presentKeys = new Set<keyof DatabaseState>();
  for (const row of rows as Array<{ collection_name: string; items: unknown }>) {
    const key = row.collection_name as keyof DatabaseState;
    if (COLLECTION_KEYS.includes(key) && Array.isArray(row.items)) {
      (parsed as Record<string, unknown>)[key] = row.items;
      presentKeys.add(key);
    }
  }

  const { state, needsPlanUpgrade } = normalizeState(parsed);
  cachedState = state;
  recordCollectionDigests(state, COLLECTION_KEYS);

  const missingOrUpgraded = COLLECTION_KEYS.filter(
    (k) => !presentKeys.has(k) || (needsPlanUpgrade && (k === 'plans' || k === 'agencies' || k === 'invoices'))
  );
  if (missingOrUpgraded.length > 0) {
    await upsertCollectionsToSupabase(client, state, missingOrUpgraded);
  }

  supabaseHydrated = true;
  lastSupabaseSyncAt = Date.now();
  return cachedState;
}

export async function ensureStoreLoaded(): Promise<DatabaseState> {
  const client = getSupabaseClient();
  if (!client) {
    return loadState();
  }

  if (writeInFlight > 0) {
    await writeQueue;
  }

  const isVercel = Boolean(process.env.VERCEL);
  const isServerlessRefreshDue = isVercel && supabaseHydrated;

  const shouldRetrySupabase =
    !supabaseHydrated && (isVercel || Date.now() - lastTableCheckAt > 4000);

  if (supabaseHydrated && cachedState && !isServerlessRefreshDue) {
    return cachedState;
  }

  if (!supabaseHydrated && cachedState && !shouldRetrySupabase) {
    return cachedState;
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = hydrateFromSupabase(client)
    .catch((err) => {
      lastSupabaseError = err instanceof Error ? err.message : String(err);
      console.error('Supabase hydration error, continuing with current store:', err);
      return loadState();
    })
    .finally(() => {
      loadPromise = null;
    });

  return loadPromise;
}

export async function initStore(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    loadState();
    console.log('[store] Persistence mode: local JSON file store');
    return;
  }
  await ensureStoreLoaded();
  if (supabaseHydrated) {
    console.log('[store] Persistence mode: Supabase (public.tekora_collections)');
  } else if (supabaseTableMissing) {
    console.log('[store] Persistence mode: awaiting public.tekora_collections table creation in Supabase');
  } else if (lastSupabaseError) {
    console.error('[store] Supabase initialization failed:', lastSupabaseError);
  }
}

export function loadState(): DatabaseState {
  if (cachedState) {
    return cachedState;
  }
  const { state, needsPlanUpgrade, existed } = readLocalStateFile();
  cachedState = state;
  if (!getSupabaseClient() && (!existed || needsPlanUpgrade)) {
    persistLocalSync(cachedState);
  }
  return cachedState;
}

export function saveState(): Promise<void> {
  const state = loadState();
  writeInFlight += 1;
  const currentWrite = writeQueue
    .then(async () => {
      try {
        const client = getSupabaseClient();
        if (client) {
          const changedKeys = COLLECTION_KEYS.filter(
            (key) => collectionDigests.get(key) !== digestCollection(state[key])
          );
          if (changedKeys.length > 0) {
            const ok = await upsertCollectionsToSupabase(client, state, changedKeys);
            if (!ok) {
              if (process.env.VERCEL) {
                throw new Error(lastSupabaseError || 'Supabase table tekora_collections is not initialized.');
              }
              persistLocalSync(state);
            }
          }
          return;
        }
        if (process.env.VERCEL) {
          throw new Error(lastSupabaseError || 'Supabase persistence is not configured on Vercel.');
        }
        persistLocalSync(state);
      } catch (err) {
        lastSupabaseError = err instanceof Error ? err.message : String(err);
        console.error('Failed to persist state:', err);
        if (process.env.VERCEL) {
          throw err;
        }
        persistLocalSync(state);
      }
    })
    .finally(() => {
      writeInFlight = Math.max(0, writeInFlight - 1);
    });
  writeQueue = currentWrite.catch(() => {});
  return currentWrite;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function addAuditLog(
  state: DatabaseState,
  params: {
    agencyId: string;
    actorUserId: string;
    actorName: string;
    action: string;
    target: string;
    details: string;
  }
) {
  const entry: AuditLogEntry = {
    id: generateId('aud'),
    agencyId: params.agencyId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    action: params.action,
    target: params.target,
    details: params.details,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(entry);
  if (state.auditLogs.length > 1000) {
    state.auditLogs = state.auditLogs.slice(0, 1000);
  }
}

export function queueOutboxEmail(
  state: DatabaseState,
  entry: Omit<EmailOutboxEntry, 'id' | 'createdAt'>
): EmailOutboxEntry {
  const item: EmailOutboxEntry = {
    ...entry,
    id: generateId('eml'),
    createdAt: new Date().toISOString(),
  };
  state.emailOutbox.unshift(item);
  if (state.emailOutbox.length > 300) {
    state.emailOutbox = state.emailOutbox.slice(0, 300);
  }
  return item;
}
