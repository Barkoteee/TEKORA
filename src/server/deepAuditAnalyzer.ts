import crypto from 'crypto';
import type {
  DeepAuditFinding,
  DeepAuditKind,
  SecurityPosture,
  Severity,
} from '../shared/types.ts';

export interface DeepAuditAnalysisOutput {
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
}

function makeFindingId(): string {
  return `daf_${crypto.randomBytes(6).toString('hex')}`;
}

function computeSummaryAndPosture(
  findings: DeepAuditFinding[],
  passedNotes: string[]
): Pick<DeepAuditAnalysisOutput, 'posture' | 'summary'> {
  const critical = findings.filter((f) => f.severity === 'Critical').length;
  const high = findings.filter((f) => f.severity === 'High').length;
  const medium = findings.filter((f) => f.severity === 'Medium').length;
  const low = findings.filter((f) => f.severity === 'Low').length;
  const informational = findings.filter((f) => f.severity === 'Informational').length;

  const posture: SecurityPosture =
    critical > 0 || high > 0 ? 'Critical' : medium > 0 || low > 0 ? 'Warning' : 'Healthy';

  return {
    posture,
    summary: {
      critical,
      high,
      medium,
      low,
      informational,
      passedChecks: passedNotes.length,
    },
  };
}

function stripSqlAndJsComments(content: string): string {
  return content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/--.*$/gm, '');
}

function lineNumberAt(content: string, index: number): string {
  if (index < 0) return 'Line 1';
  const line = content.slice(0, index).split(/\r?\n/).length;
  return `Line ${line}`;
}

const SENSITIVE_COLLECTIONS_RE =
  /\b(users?|profiles?|accounts?|admins?|roles?|orders?|payments?|subscriptions?|plans?|billing|invoices?|wallets?|credits?|licenses?|tenants?|agencies)\b/i;

const PRIVILEGE_FIELDS = [
  'role',
  'isAdmin',
  'admin',
  'is_admin',
  'permissions',
  'plan',
  'planId',
  'plan_id',
  'tier',
  'subscription',
  'subscriptionStatus',
  'subscription_status',
  'credits',
  'balance',
  'paid',
  'isVerified',
];

export function analyzeFirestoreRules(rawContent: string): DeepAuditAnalysisOutput {
  const findings: DeepAuditFinding[] = [];
  const passedNotes: string[] = [];
  const cleaned = rawContent
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, '');

  // 1. Rules version check
  if (/rules_version\s*=\s*['"]2['"]/.test(cleaned)) {
    passedNotes.push('Firestore rules_version = "2" is explicitly declared.');
  } else {
    findings.push({
      id: makeFindingId(),
      ruleKey: 'firestore_legacy_version',
      title: 'Firestore rules_version = "2" is not declared',
      severity: 'Low',
      lineHint: 'Line 1',
      whyMatters:
        'Rules without rules_version = "2" default to legacy v1 behavior where recursive wildcards and collection group queries behave unpredictably.',
      remediation: "Add rules_version = '2'; at the very top of firestore.rules.",
    });
  }

  // 2. Global wildcard catch-all with allow true or auth-only
  const wildcardBlockRe = /match\s+\/\{document=\*\*\}\s*\{([^}]*)\}/gi;
  for (const m of cleaned.matchAll(wildcardBlockRe)) {
    const body = m[1] || '';
    const lineHint = lineNumberAt(cleaned, m.index ?? 0);
    if (/allow\s+[^;]*:\s*if\s+true\b/i.test(body)) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'firestore_wildcard_open',
        title: 'Global database rule allows public read/write to all collections',
        severity: 'Critical',
        lineHint,
        snippet: m[0].slice(0, 180).trim(),
        whyMatters:
          'match /{document=**} with allow ... if true grants every unauthenticated visitor full access to read, overwrite, or delete any document in your database.',
        remediation:
          'Replace the wildcard catch-all with allow read, write: if false; and write strict per-collection rules.',
      });
    } else if (/allow\s+[^;]*:\s*if\s+request\.auth\s*!=\s*null\b/i.test(body)) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'firestore_wildcard_auth_only',
        title: 'Global database wildcard grants any signed-in user access to everything',
        severity: 'Critical',
        lineHint,
        snippet: m[0].slice(0, 180).trim(),
        whyMatters:
          'Any user who creates a free account can read or modify every other customer record, admin flag, and payment package.',
        remediation:
          'Deny match /{document=**} by default (allow read, write: if false;) and enforce document ownership and protected fields per collection.',
      });
    }
  }

  // 3. Scan every `allow ...: if ...;` statement with surrounding match context
  const matchStack: { path: string; startLine: number }[] = [];
  const lines = cleaned.split(/\r?\n/);
  let braceDepth = 0;
  const depthToPath = new Map<number, string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const matchDecl = line.match(/\bmatch\s+(\/[^\s{]+)/);
    if (matchDecl) {
      matchStack.push({ path: matchDecl[1], startLine: i + 1 });
      depthToPath.set(braceDepth + 1, matchDecl[1]);
    }
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    braceDepth += opens - closes;
    for (const d of Array.from(depthToPath.keys())) {
      if (d > braceDepth) depthToPath.delete(d);
    }

    const allowMatch = line.match(/\ballow\s+([^:]+):\s*if\s+([^;]+);?/i);
    if (!allowMatch) continue;

    const ops = allowMatch[1].toLowerCase();
    const cond = allowMatch[2].trim();
    const currentPath = Array.from(depthToPath.values()).join('') || '/';
    const lineHint = `Line ${i + 1}`;
    const snippet = `${currentPath} -> ${allowMatch[0].trim()}`.slice(0, 180);
    const isWriteOp = /\b(write|create|update|delete)\b/.test(ops);
    const isSensitiveCol = SENSITIVE_COLLECTIONS_RE.test(currentPath);

    // `if true` anywhere (excluding the global wildcard already caught)
    if (/^true$/i.test(cond) && !currentPath.includes('{document=**}')) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'firestore_allow_if_true',
        title: `Unrestricted public "${allowMatch[1].trim()}" rule on ${currentPath}`,
        severity: isWriteOp || isSensitiveCol ? 'Critical' : 'High',
        lineHint,
        snippet,
        whyMatters: isWriteOp
          ? `Anyone on the internet—even without logging in—can modify or create records in ${currentPath}.`
          : `Anyone on the internet can read all records inside ${currentPath} without authentication.`,
        remediation:
          'Require authentication (request.auth != null), verify ownership (request.auth.uid == userId), and restrict sensitive fields.',
      });
      continue;
    }

    // Auth-only write rule without ownership / admin / field checks
    const authOnly =
      /^request\.auth\s*!=\s*null$/i.test(cond) ||
      /^request\.auth\.uid\s*!=\s*null$/i.test(cond);
    if (authOnly && isWriteOp) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'firestore_auth_only_write',
        title: `Any logged-in user can write to ${currentPath} without ownership check`,
        severity: isSensitiveCol ? 'Critical' : 'High',
        lineHint,
        snippet,
        whyMatters:
          'Checking only request.auth != null means any newly signed-up user can alter or overwrite another user’s documents, subscriptions, or privileges.',
        remediation:
          'Add ownership checks (request.auth.uid == userId or resource.data.userId == request.auth.uid) and admin-role checks.',
      });
    }
  }

  // 4. Specifically inspect sensitive user/profile/subscription match blocks for privilege-field protection
  const sensitiveBlockRe =
    /match\s+\/(users?|profiles?|accounts?|orders?|subscriptions?|plans?|agencies)\/\{[^}]+\}\s*\{([\s\S]*?)\}/gi;
  let checkedPrivilegeProtection = false;
  for (const m of cleaned.matchAll(sensitiveBlockRe)) {
    const colName = m[1];
    const block = m[2] || '';
    const lineHint = lineNumberAt(cleaned, m.index ?? 0);
    const allowsClientModify = /\ballow\s+[^;]*\b(write|create|update)\b[^;]*:/i.test(block);
    if (!allowsClientModify) continue;

    checkedPrivilegeProtection = true;
    const hasFieldGuard =
      /affectedKeys\s*\(|unchangedKeys\s*\(|hasOnly\s*\(|!request\.resource\.data\.keys\(\)\.hasAny/i.test(block) ||
      PRIVILEGE_FIELDS.some((field) =>
        new RegExp(`request\\.resource\\.data\\.${field}\\s*==\\s*resource\\.data\\.${field}`, 'i').test(block)
      );

    if (!hasFieldGuard) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'firestore_unguarded_privilege_fields',
        title: `Self-write on /${colName} does not block changing role, isAdmin, or package/plan fields`,
        severity: 'Critical',
        lineHint,
        snippet: `match /${colName}/... allows client create/update without affectedKeys()/unchangedKeys() field locks`,
        whyMatters:
          'This is a classic privilege-escalation and free-package bug: a normal user allowed to update their own profile document can send { role: "admin", isAdmin: true, plan: "pro" } from browser DevTools and grant themselves admin access or paid packages for free.',
        remediation:
          'Lock down role, isAdmin, plan, subscriptionStatus, and credits on create and update using request.resource.data.diff(resource.data).affectedKeys().hasAny([...]) == false (or move package/role writes exclusively to trusted server/Cloud Functions).',
      });
    } else {
      passedNotes.push(
        `Protected field validation (affectedKeys/unchangedKeys/field lock) detected on /${colName}.`
      );
    }
  }

  if (!checkedPrivilegeProtection && /affectedKeys\s*\(|unchangedKeys\s*\(/i.test(cleaned)) {
    passedNotes.push('Field-level write protection (affectedKeys / unchangedKeys) detected in rules.');
  }
  if (/function\s+isAdmin|customClaims|token\.admin|request\.auth\.token\.role/i.test(cleaned)) {
    passedNotes.push('Role/custom-claim verification helper detected.');
  }

  return {
    ...computeSummaryAndPosture(findings, passedNotes),
    findings,
    passedNotes,
  };
}

export function analyzeSupabaseRls(rawContent: string): DeepAuditAnalysisOutput {
  const findings: DeepAuditFinding[] = [];
  const passedNotes: string[] = [];
  const cleaned = stripSqlAndJsComments(rawContent);

  // 1. Track CREATE TABLE declarations and ENABLE ROW LEVEL SECURITY statements
  const createdTables = new Map<string, string>();
  const createTableRe = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:([a-zA-Z_][a-zA-Z0-9_]*)\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/gi;
  for (const m of cleaned.matchAll(createTableRe)) {
    const schema = (m[1] || 'public').toLowerCase();
    const table = m[2].toLowerCase();
    if (!createdTables.has(table)) {
      createdTables.set(`${schema}.${table}`, lineNumberAt(cleaned, m.index ?? 0));
    }
  }

  const rlsEnabledTables = new Set<string>();
  const enableRlsRe =
    /ALTER\s+TABLE(?:\s+IF\s+EXISTS)?(?:\s+ONLY)?\s+(?:([a-zA-Z_][a-zA-Z0-9_]*)\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi;
  for (const m of cleaned.matchAll(enableRlsRe)) {
    const schema = (m[1] || 'public').toLowerCase();
    const table = m[2].toLowerCase();
    rlsEnabledTables.add(`${schema}.${table}`);
    rlsEnabledTables.add(table);
  }

  for (const [fullName, lineHint] of createdTables.entries()) {
    const shortName = fullName.split('.').pop() || fullName;
    if (!rlsEnabledTables.has(fullName) && !rlsEnabledTables.has(shortName)) {
      const isSensitive = SENSITIVE_COLLECTIONS_RE.test(shortName);
      findings.push({
        id: makeFindingId(),
        ruleKey: 'supabase_rls_not_enabled',
        title: `Row-Level Security (RLS) is not enabled on table "${fullName}"`,
        severity: isSensitive ? 'Critical' : 'High',
        lineHint,
        snippet: `CREATE TABLE ${fullName} (missing ALTER TABLE ... ENABLE ROW LEVEL SECURITY)`,
        whyMatters:
          'In Supabase, any table in the exposed public schema without RLS enabled allows anyone with the public anon key to query, insert, update, or delete rows directly via the REST API.',
        remediation: `Run ALTER TABLE ${fullName} ENABLE ROW LEVEL SECURITY; and add explicit policies restricting access.`,
      });
    } else {
      passedNotes.push(`Row-Level Security enabled on ${fullName}.`);
    }
  }

  if (createdTables.size === 0 && rlsEnabledTables.size > 0) {
    passedNotes.push(`Detected ENABLE ROW LEVEL SECURITY for ${rlsEnabledTables.size} table reference(s).`);
  }

  // 2. Inspect CREATE POLICY statements
  const policyRe =
    /CREATE\s+POLICY\s+["']?([^"'\n]+?)["']?\s+ON\s+(?:([a-zA-Z_][a-zA-Z0-9_]*)\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?([\s\S]*?);/gi;
  let hasServiceRoleScope = false;

  for (const m of cleaned.matchAll(policyRe)) {
    const policyName = m[1].trim();
    const tableName = m[3].toLowerCase();
    const body = m[4] || '';
    const lineHint = lineNumberAt(cleaned, m.index ?? 0);
    const isServiceOnly = /\bTO\s+service_role\b/i.test(body);

    if (isServiceOnly) {
      hasServiceRoleScope = true;
      continue;
    }

    const hasUsingTrue = /\bUSING\s*\(\s*true\s*\)/i.test(body);
    const hasCheckTrue = /\bWITH\s+CHECK\s*\(\s*true\s*\)/i.test(body);
    const forOpMatch = body.match(/\bFOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i);
    const op = (forOpMatch?.[1] || 'ALL').toUpperCase();
    const isWritePolicy = ['ALL', 'INSERT', 'UPDATE', 'DELETE'].includes(op);
    const isSensitiveTable = SENSITIVE_COLLECTIONS_RE.test(tableName);

    if (hasUsingTrue || hasCheckTrue) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'supabase_permissive_policy_true',
        title: `Overly permissive policy "${policyName}" on "${tableName}" (${op} = true)`,
        severity: isWritePolicy ? 'Critical' : isSensitiveTable ? 'High' : 'Medium',
        lineHint,
        snippet: `CREATE POLICY "${policyName}" ON ${tableName} ... ${hasUsingTrue ? 'USING (true)' : 'WITH CHECK (true)'}`,
        whyMatters: isWritePolicy
          ? `Any unauthenticated visitor or signed-in user can ${op.toLowerCase()} rows in "${tableName}" via Supabase's public API.`
          : `All rows in "${tableName}" are readable publicly via Supabase's anon API key.`,
        remediation: `Restrict the policy with auth.uid() = user_id (or TO service_role if server-only).`,
      });
    }

    // Privilege escalation check on user/profile/account UPDATE policies
    if (
      (op === 'UPDATE' || op === 'ALL') &&
      isSensitiveTable &&
      /auth\.uid\s*\(\)/i.test(body)
    ) {
      const checksProtectedColumn =
        /\b(role|is_admin|plan|plan_id|subscription|credits|tier)\b/i.test(body) &&
        /\bWITH\s+CHECK\b/i.test(body);
      const hasTriggerOrColRevoke =
        /REVOKE\s+UPDATE\s*\(/i.test(cleaned) || /CREATE\s+TRIGGER\b/i.test(cleaned);
      if (!checksProtectedColumn && !hasTriggerOrColRevoke) {
        findings.push({
          id: makeFindingId(),
          ruleKey: 'supabase_unguarded_privilege_update',
          title: `Update policy "${policyName}" on "${tableName}" may allow users to modify role or plan columns`,
          severity: 'Critical',
          lineHint,
          snippet: `Policy "${policyName}" permits user UPDATE on ${tableName} without column lock or immutable WITH CHECK`,
          whyMatters:
            'If a user is allowed to update their own row in users/profiles/accounts without column-level restrictions or a BEFORE UPDATE trigger, they can send { role: "admin", plan: "enterprise" } directly to Supabase REST API.',
          remediation:
            'Either add WITH CHECK ensuring role/is_admin/plan match the existing row (or use REVOKE UPDATE (role, is_admin, plan) ON table FROM authenticated, anon; or move privileged columns to a server-only table).',
        });
      }
    }
  }

  if (hasServiceRoleScope) {
    passedNotes.push('Detected policies explicitly restricted TO service_role.');
  }

  // 3. Check GRANT ALL to anon/authenticated
  const grantAllRe =
    /GRANT\s+ALL(?:\s+PRIVILEGES)?\s+ON\s+(?:TABLE\s+)?(?:[a-zA-Z_][a-zA-Z0-9_]*\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s+TO\s+([^;]+);/gi;
  for (const m of cleaned.matchAll(grantAllRe)) {
    const tableName = m[1].toLowerCase();
    const targetRoles = m[2].toLowerCase();
    if (/\b(anon|authenticated|public)\b/.test(targetRoles)) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'supabase_broad_grant',
        title: `Broad GRANT ALL ON "${tableName}" to ${m[2].trim()}`,
        severity: SENSITIVE_COLLECTIONS_RE.test(tableName) ? 'High' : 'Medium',
        lineHint: lineNumberAt(cleaned, m.index ?? 0),
        snippet: m[0].slice(0, 160).trim(),
        whyMatters:
          'Granting ALL privileges to anon or authenticated relies entirely on RLS never failing; any missing RLS policy leaves the table completely open.',
        remediation: 'Follow least privilege: grant only needed SELECT/INSERT/UPDATE columns and ensure RLS is enabled.',
      });
    }
  }

  // 4. SECURITY DEFINER functions without search_path pinning
  const secDefRe = /CREATE(?:\s+OR\s+REPLACE)?\s+FUNCTION\s+([a-zA-Z0-9_.]+)[\s\S]{0,600}?SECURITY\s+DEFINER([\s\S]{0,250}?)\$\$/gi;
  for (const m of cleaned.matchAll(secDefRe)) {
    const fnName = m[1];
    const headerSlice = m[0];
    if (!/\bSET\s+search_path\b/i.test(headerSlice)) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'supabase_security_definer_search_path',
        title: `SECURITY DEFINER function "${fnName}" does not pin search_path`,
        severity: 'High',
        lineHint: lineNumberAt(cleaned, m.index ?? 0),
        snippet: `FUNCTION ${fnName} ... SECURITY DEFINER (missing SET search_path = public)`,
        whyMatters:
          'SECURITY DEFINER functions run with elevated database owner privileges; without SET search_path, object lookup ambiguity can allow privilege escalation.',
        remediation: `Add SET search_path = public, pg_temp to ${fnName} and verify auth.uid() inside the function body.`,
      });
    }
  }

  return {
    ...computeSummaryAndPosture(findings, passedNotes),
    findings,
    passedNotes,
  };
}

function cleanNpmSemver(spec: string): string | null {
  const cleaned = spec.trim().replace(/^[\^~>=<\s]+/, '');
  const m = cleaned.match(/^(\d+\.\d+\.\d+)/);
  return m ? m[1] : null;
}

function semverLt(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) < (pb[i] || 0)) return true;
    if ((pa[i] || 0) > (pb[i] || 0)) return false;
  }
  return false;
}

const OFFLINE_ADVISORY_BASELINES: Record<
  string,
  { minSafe: string; severity: Severity; advisory: string }
> = {
  express: {
    minSafe: '4.21.0',
    severity: 'High',
    advisory: 'Older Express 4.x releases are affected by path-to-regexp ReDoS and redirect/XSS advisories.',
  },
  jsonwebtoken: {
    minSafe: '9.0.0',
    severity: 'Critical',
    advisory: 'jsonwebtoken < 9.0.0 contains key-confusion and insecure default algorithm verification CVEs.',
  },
  axios: {
    minSafe: '1.7.4',
    severity: 'High',
    advisory: 'Older axios releases have known SSRF and CSRF/proxy header leakage vulnerabilities.',
  },
  lodash: {
    minSafe: '4.17.21',
    severity: 'High',
    advisory: 'lodash < 4.17.21 is vulnerable to prototype pollution and command injection CVEs.',
  },
  next: {
    minSafe: '14.2.15',
    severity: 'High',
    advisory: 'Older Next.js releases have SSRF, cache poisoning, and authorization bypass advisories.',
  },
  firebase: {
    minSafe: '10.9.0',
    severity: 'Medium',
    advisory: 'Older Firebase SDK releases include outdated transitive dependencies (e.g., undici/protobufjs).',
  },
  '@supabase/supabase-js': {
    minSafe: '2.45.0',
    severity: 'Medium',
    advisory: 'Upgrade @supabase/supabase-js to receive latest auth session and transport fixes.',
  },
};

export async function analyzePackageJson(rawContent: string): Promise<DeepAuditAnalysisOutput> {
  let parsed: any;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    throw new Error('Invalid JSON: please paste or upload a valid package.json file.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('package.json must be a valid JSON object.');
  }

  const findings: DeepAuditFinding[] = [];
  const passedNotes: string[] = [];

  const allDeps: { name: string; spec: string; dev: boolean }[] = [];
  if (parsed.dependencies && typeof parsed.dependencies === 'object') {
    for (const [name, spec] of Object.entries(parsed.dependencies)) {
      if (typeof spec === 'string') allDeps.push({ name, spec, dev: false });
    }
  }
  if (parsed.devDependencies && typeof parsed.devDependencies === 'object') {
    for (const [name, spec] of Object.entries(parsed.devDependencies)) {
      if (typeof spec === 'string') allDeps.push({ name, spec, dev: true });
    }
  }

  if (allDeps.length === 0) {
    throw new Error('No dependencies or devDependencies were found inside package.json.');
  }

  // Flag unpinned / insecure registry specifiers
  for (const dep of allDeps) {
    const s = dep.spec.trim().toLowerCase();
    if (s.startsWith('http://') || s.startsWith('git+http://')) {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'pkg_insecure_source_url',
        title: `Insecure unencrypted package source for "${dep.name}" (${dep.spec})`,
        severity: 'High',
        snippet: `"${dep.name}": "${dep.spec}"`,
        whyMatters:
          'Installing packages over plaintext HTTP allows man-in-the-middle attackers to inject malicious code during build or deploy.',
        remediation: `Pin "${dep.name}" to an official npm semver version or HTTPS registry source.`,
      });
    } else if (s === '*' || s === 'latest') {
      findings.push({
        id: makeFindingId(),
        ruleKey: 'pkg_unpinned_wildcard',
        title: `Unpinned wildcard version "${dep.spec}" for "${dep.name}"`,
        severity: 'Medium',
        snippet: `"${dep.name}": "${dep.spec}"`,
        whyMatters:
          'Using "*" or "latest" pulls unreviewed major or compromised releases automatically on future builds.',
        remediation: `Pin "${dep.name}" to a tested semver range and commit your lockfile.`,
      });
    }
  }

  const versionedDeps = allDeps
    .map((d) => ({ ...d, cleanVersion: cleanNpmSemver(d.spec) }))
    .filter((d): d is { name: string; spec: string; dev: boolean; cleanVersion: string } => Boolean(d.cleanVersion))
    .slice(0, 100);

  let source: 'osv_live' | 'offline_fallback' = 'osv_live';
  let vulnerableCount = 0;

  try {
    const resp = await fetch('https://api.osv.dev/v1/querybatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        queries: versionedDeps.map((d) => ({
          package: { name: d.name, ecosystem: 'npm' },
          version: d.cleanVersion,
        })),
      }),
      signal: AbortSignal.timeout(4500),
    });

    if (!resp.ok) {
      throw new Error(`OSV returned HTTP ${resp.status}`);
    }

    const data = (await resp.json()) as {
      results?: Array<{ vulns?: Array<{ id: string; modified?: string }> }>;
    };
    const results = Array.isArray(data.results) ? data.results : [];

    // Fetch details for up to 8 unique vuln IDs in parallel for rich reporting
    const vulnIdsToFetch = new Set<string>();
    const perDepVulns: { dep: typeof versionedDeps[number]; ids: string[] }[] = [];

    for (let i = 0; i < versionedDeps.length; i++) {
      const ids = (results[i]?.vulns || []).map((v) => v.id).filter(Boolean);
      if (ids.length > 0) {
        vulnerableCount++;
        perDepVulns.push({ dep: versionedDeps[i], ids });
        for (const id of ids.slice(0, 2)) {
          if (vulnIdsToFetch.size < 10) vulnIdsToFetch.add(id);
        }
      }
    }

    const vulnDetailsMap = new Map<string, { summary?: string; severity?: Severity }>();
    await Promise.all(
      Array.from(vulnIdsToFetch).map(async (id) => {
        try {
          const dRes = await fetch(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, {
            signal: AbortSignal.timeout(2500),
          });
          if (!dRes.ok) return;
          const vJson = (await dRes.json()) as {
            summary?: string;
            database_specific?: { severity?: string };
          };
          const rawSev = (vJson.database_specific?.severity || '').toUpperCase();
          const sev: Severity =
            rawSev === 'CRITICAL'
              ? 'Critical'
              : rawSev === 'HIGH'
              ? 'High'
              : rawSev === 'LOW'
              ? 'Low'
              : 'Medium';
          vulnDetailsMap.set(id, { summary: vJson.summary, severity: sev });
        } catch {
          // Ignore individual detail fetch failure
        }
      })
    );

    for (const entry of perDepVulns) {
      const primaryId = entry.ids[0];
      const detail = vulnDetailsMap.get(primaryId);
      const severity: Severity = detail?.severity || (entry.dep.dev ? 'Medium' : 'High');
      findings.push({
        id: makeFindingId(),
        ruleKey: 'pkg_osv_vulnerability',
        title: `Known vulnerability in "${entry.dep.name}@${entry.dep.cleanVersion}" (${entry.ids.slice(0, 3).join(', ')})`,
        severity,
        snippet: `"${entry.dep.name}": "${entry.dep.spec}" (${entry.ids.length} OSV advisory IDs)`,
        whyMatters:
          detail?.summary ||
          `${entry.dep.name}@${entry.dep.cleanVersion} matches ${entry.ids.length} published npm security advisory record(s) in the OSV database.`,
        remediation: `Upgrade "${entry.dep.name}" to the latest patched version via npm update / bun update and re-audit with npm audit.`,
      });
    }
  } catch {
    // Graceful fallback if OSV API is unreachable
    source = 'offline_fallback';
    for (const dep of versionedDeps) {
      const baseline = OFFLINE_ADVISORY_BASELINES[dep.name];
      if (baseline && semverLt(dep.cleanVersion, baseline.minSafe)) {
        vulnerableCount++;
        findings.push({
          id: makeFindingId(),
          ruleKey: 'pkg_offline_advisory',
          title: `Outdated package "${dep.name}@${dep.cleanVersion}" (recommended >= ${baseline.minSafe})`,
          severity: baseline.severity,
          snippet: `"${dep.name}": "${dep.spec}"`,
          whyMatters: baseline.advisory,
          remediation: `Upgrade "${dep.name}" to version ${baseline.minSafe} or newer.`,
        });
      }
    }
  }

  if (vulnerableCount === 0) {
    passedNotes.push(
      `Checked ${versionedDeps.length} versioned npm package(s) (${source === 'osv_live' ? 'live OSV database' : 'offline baseline'}) — zero known advisories matched.`
    );
  }

  return {
    ...computeSummaryAndPosture(findings, passedNotes),
    findings,
    passedNotes,
    dependencyStats: {
      totalChecked: versionedDeps.length,
      vulnerablePackages: vulnerableCount,
      source,
    },
  };
}

export function runDeepAuditAnalysis(
  kind: DeepAuditKind,
  rawContent: string
): Promise<DeepAuditAnalysisOutput> | DeepAuditAnalysisOutput {
  if (kind === 'firestore_rules') {
    return analyzeFirestoreRules(rawContent);
  }
  if (kind === 'supabase_rls') {
    return analyzeSupabaseRls(rawContent);
  }
  return analyzePackageJson(rawContent);
}
