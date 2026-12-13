import dns from 'dns';
import http from 'http';
import https from 'https';
import net from 'net';
import tls from 'tls';
import {
  CategoryAssessment,
  CategoryCheckItem,
  CheckCategory,
  ScanSnapshot,
  SecurityPosture,
  Severity,
} from '../shared/types.ts';

const REQUEST_TIMEOUT_MS = 8500;
const MAX_MAIN_BODY_BYTES = 1_500_000;
const MAX_PROBE_BODY_BYTES = 65_536;
const MAX_REDIRECTS = 5;

export interface DetectedFindingDraft {
  ruleKey: string;
  category: CheckCategory;
  title: string;
  severity: Severity;
  confidence: 'High' | 'Medium' | 'Low';
  affectedResource: string;
  detectionMethod: string;
  whatDetected: string;
  whyMatters: string;
  evidence: string;
  remediation: string;
}

export interface EngineScanOutput {
  status: 'completed' | 'failed';
  errorMessage?: string;
  posture: SecurityPosture;
  httpStatusCode?: number;
  resolvedIp?: string;
  categories: CategoryAssessment[];
  findings: DetectedFindingDraft[];
  snapshot?: ScanSnapshot;
  changesDetected: string[];
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    num = (num << 8) | octet;
  }
  return num >>> 0;
}

function inCidr4(ipInt: number, baseIp: string, prefix: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isRestrictedIp(rawIp: string): boolean {
  let ip = rawIp.trim().toLowerCase();
  if (ip.includes('%')) {
    ip = ip.split('%')[0];
  }
  if (net.isIPv4(ip)) {
    const num = ipv4ToInt(ip);
    if (num === null) return true;
    const blockedRanges: [string, number][] = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10], // CGNAT
      ['127.0.0.0', 8], // Loopback
      ['169.254.0.0', 16], // Link-local / cloud metadata
      ['172.16.0.0', 12], // Private
      ['192.0.0.0', 24],
      ['192.0.2.0', 24],
      ['192.88.99.0', 24],
      ['192.168.0.0', 16], // Private
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4], // Multicast
      ['240.0.0.0', 4], // Reserved
    ];
    return blockedRanges.some(([base, prefix]) => inCidr4(num, base, prefix));
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice('::ffff:'.length);
      if (net.isIPv4(mapped)) {
        return isRestrictedIp(mapped);
      }
    }
    const firstHextet = ip.split(':')[0] || '0';
    const val = parseInt(firstHextet, 16);
    if (Number.isNaN(val)) return true;
    // fc00::/7 Unique Local, fe80::/10 Link-local, ff00::/8 Multicast
    if ((val & 0xfe00) === 0xfc00) return true;
    if ((val & 0xffc0) === 0xfe80) return true;
    if ((val & 0xff00) === 0xff00) return true;
    return false;
  }

  return true;
}

export function validatePublicUrl(inputUrl: string): URL {
  const trimmed = inputUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Please enter a valid website URL (e.g., https://example.com).');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS website URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname.length > 253) {
    throw new Error('Invalid website hostname.');
  }
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localdomain')
  ) {
    throw new Error('Monitoring local or internal hostnames is prohibited by security policy.');
  }
  if (net.isIP(hostname) && isRestrictedIp(hostname)) {
    throw new Error('Monitoring loopback, private, or link-local IP addresses is prohibited.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Only standard web ports (80 and 443) are permitted for monitoring.');
  }
  return parsed;
}

interface ResolvedTarget {
  address: string;
  family: 4 | 6;
}

async function resolveSafeTarget(hostname: string): Promise<ResolvedTarget> {
  if (net.isIP(hostname)) {
    if (isRestrictedIp(hostname)) {
      throw new Error(`Blocked restricted IP address (${hostname}).`);
    }
    return { address: hostname, family: net.isIPv6(hostname) ? 6 : 4 };
  }
  const records = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error(`DNS resolution failed for ${hostname}.`);
  }
  for (const rec of records) {
    if (isRestrictedIp(rec.address)) {
      throw new Error(
        `DNS for ${hostname} resolved to a restricted or private network address (${rec.address}).`
      );
    }
  }
  const ipv4 = records.find((r) => r.family === 4);
  const chosen = ipv4 || records[0];
  return {
    address: chosen.address,
    family: chosen.family === 6 ? 6 : 4,
  };
}

interface HttpFetchResult {
  finalUrl: URL;
  resolvedIp: string;
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  setCookieHeaders: string[];
  bodyText: string;
  redirectChain: string[];
  httpRedirectedToHttps: boolean;
}

function pinnedLookup(resolved: ResolvedTarget) {
  return (
    _hostname: string,
    options: dns.LookupOptions | ((err: NodeJS.ErrnoException | null, address: string, family: number) => void),
    cb?: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void
  ) => {
    const callback = typeof options === 'function' ? options : cb;
    const all = typeof options === 'object' && options?.all;
    if (!callback) return;
    if (all) {
      (
        callback as unknown as (
          err: NodeJS.ErrnoException | null,
          addresses: dns.LookupAddress[]
        ) => void
      )(null, [{ address: resolved.address, family: resolved.family }]);
    } else {
      (callback as (err: NodeJS.ErrnoException | null, address: string, family: number) => void)(
        null,
        resolved.address,
        resolved.family
      );
    }
  };
}

async function singlePinnedRequest(
  targetUrl: URL,
  resolved: ResolvedTarget,
  method: 'GET' | 'HEAD',
  maxBytes: number,
  timeoutMs = REQUEST_TIMEOUT_MS,
  extraHeaders?: Record<string, string>
): Promise<{
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  bodyText: string;
}> {
  return new Promise((resolve, reject) => {
    const isHttps = targetUrl.protocol === 'https:';
    const lib = isHttps ? https : http;
    const req = lib.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port ? Number(targetUrl.port) : isHttps ? 443 : 80,
        path: `${targetUrl.pathname || '/'}${targetUrl.search || ''}`,
        method,
        timeout: timeoutMs,
        lookup: pinnedLookup(resolved) as unknown as typeof dns.lookup,
        rejectUnauthorized: false, // We inspect TLS separately with full strict verification
        headers: {
          'User-Agent': 'TEKORA-Monitor/1.0 (+https://tekora.security/passive-monitor)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          Host: targetUrl.host,
          ...(extraHeaders || {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        let finished = false;

        res.on('data', (chunk: Buffer) => {
          if (finished) return;
          total += chunk.length;
          if (total > maxBytes) {
            chunks.push(chunk.subarray(0, Math.max(0, maxBytes - (total - chunk.length))));
            finished = true;
            res.destroy();
            resolve({
              statusCode: res.statusCode || 0,
              headers: res.headers,
              bodyText: Buffer.concat(chunks).toString('utf8'),
            });
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => {
          if (finished) return;
          finished = true;
          resolve({
            statusCode: res.statusCode || 0,
            headers: res.headers,
            bodyText: Buffer.concat(chunks).toString('utf8'),
          });
        });

        res.on('error', (err) => {
          if (!finished) {
            finished = true;
            reject(err);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on('error', (err) => reject(err));
    req.end();
  });
}

async function safeFetchWithRedirects(startUrl: URL): Promise<HttpFetchResult> {
  let currentUrl = startUrl;
  const redirectChain: string[] = [];
  let httpRedirectedToHttps = false;
  let lastResolvedIp = '';

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const resolved = await resolveSafeTarget(currentUrl.hostname);
    lastResolvedIp = resolved.address;
    const response = await singlePinnedRequest(currentUrl, resolved, 'GET', MAX_MAIN_BODY_BYTES);
    const status = response.statusCode;

    if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
      const nextRaw = new URL(response.headers.location, currentUrl.toString()).toString();
      const nextUrl = validatePublicUrl(nextRaw);
      if (currentUrl.protocol === 'http:' && nextUrl.protocol === 'https:') {
        httpRedirectedToHttps = true;
      }
      redirectChain.push(`${status} -> ${nextUrl.toString()}`);
      currentUrl = nextUrl;
      continue;
    }

    const rawSetCookie = response.headers['set-cookie'];
    const setCookieHeaders = Array.isArray(rawSetCookie)
      ? rawSetCookie
      : rawSetCookie
      ? [rawSetCookie]
      : [];

    return {
      finalUrl: currentUrl,
      resolvedIp: lastResolvedIp,
      statusCode: status,
      headers: response.headers,
      setCookieHeaders,
      bodyText: response.bodyText,
      redirectChain,
      httpRedirectedToHttps,
    };
  }

  throw new Error(`Exceeded maximum redirect depth (${MAX_REDIRECTS} hops).`);
}

interface TlsInspection {
  available: boolean;
  authorized: boolean;
  authorizationError?: string;
  protocol?: string;
  cipher?: string;
  issuer?: string;
  subject?: string;
  subjectAltName?: string;
  validFrom?: string;
  validTo?: string;
  daysRemaining?: number;
  error?: string;
}

async function inspectTlsCertificate(hostname: string, resolved: ResolvedTarget): Promise<TlsInspection> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      {
        host: resolved.address,
        port: 443,
        servername: hostname,
        rejectUnauthorized: false,
        timeout: REQUEST_TIMEOUT_MS,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate(false);
          const protocol = socket.getProtocol() || undefined;
          const cipherInfo = socket.getCipher();
          const authorized = socket.authorized;
          const authorizationError = socket.authorizationError
            ? String(socket.authorizationError)
            : undefined;

          if (!cert || !cert.valid_to) {
            socket.end();
            resolve({
              available: true,
              authorized: false,
              authorizationError: 'No peer TLS certificate was presented.',
              protocol,
            });
            return;
          }

          const validToDate = new Date(cert.valid_to);
          const daysRemaining = Math.floor((validToDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          const issuerParts = [cert.issuer?.O, cert.issuer?.CN].filter(Boolean);
          const subjectParts = [cert.subject?.CN].filter(Boolean);

          socket.end();
          resolve({
            available: true,
            authorized,
            authorizationError,
            protocol,
            cipher: cipherInfo?.name,
            issuer: issuerParts.join(' — ') || 'Unknown Issuer',
            subject: subjectParts.join(' — ') || hostname,
            subjectAltName: cert.subjectaltname,
            validFrom: cert.valid_from,
            validTo: cert.valid_to,
            daysRemaining,
          });
        } catch (err: any) {
          socket.destroy();
          resolve({
            available: false,
            authorized: false,
            error: err?.message || 'Unable to inspect TLS certificate.',
          });
        }
      }
    );

    socket.on('timeout', () => {
      socket.destroy();
      resolve({
        available: false,
        authorized: false,
        error: 'TLS handshake timed out on port 443.',
      });
    });

    socket.on('error', (err) => {
      resolve({
        available: false,
        authorized: false,
        error: err.message,
      });
    });
  });
}

async function checkHttpToHttpsRedirect(
  hostname: string
): Promise<{ status: 'pass' | 'fail' | 'inconclusive'; redirectsToHttps: boolean; detail: string }> {
  try {
    const httpUrl = validatePublicUrl(`http://${hostname}/`);
    const resolved = await resolveSafeTarget(hostname);
    const resp = await singlePinnedRequest(httpUrl, resolved, 'HEAD', MAX_PROBE_BODY_BYTES, 4500);
    const loc = resp.headers.location || '';
    const redirects =
      [301, 302, 303, 307, 308].includes(resp.statusCode) && loc.toLowerCase().startsWith('https://');
    return {
      status: redirects ? 'pass' : 'fail',
      redirectsToHttps: redirects,
      detail: redirects
        ? `HTTP port 80 responded ${resp.statusCode} redirecting to ${loc}`
        : `HTTP port 80 responded ${resp.statusCode}${loc ? ` (Location: ${loc})` : ' without HTTPS redirect'}`,
    };
  } catch (err: any) {
    return {
      status: 'inconclusive',
      redirectsToHttps: false,
      detail: `Port 80 probe could not complete (${err?.message || 'connection closed or timed out'})`,
    };
  }
}

async function inspectDnsSecurity(hostname: string): Promise<{
  spfRecord?: string;
  dmarcRecord?: string;
  caaRecords: string[];
  mxCount: number;
}> {
  const apex = hostname.replace(/^www\./i, '');
  let spfRecord: string | undefined;
  let dmarcRecord: string | undefined;
  const caaRecords: string[] = [];
  let mxCount = 0;

  try {
    const txt = await dns.promises.resolveTxt(apex);
    for (const entry of txt) {
      const joined = entry.join('');
      if (joined.toLowerCase().startsWith('v=spf1')) {
        spfRecord = joined;
        break;
      }
    }
  } catch {
    // TXT absent
  }

  try {
    const dmarcTxt = await dns.promises.resolveTxt(`_dmarc.${apex}`);
    for (const entry of dmarcTxt) {
      const joined = entry.join('');
      if (joined.toLowerCase().startsWith('v=dmarc1')) {
        dmarcRecord = joined;
        break;
      }
    }
  } catch {
    // DMARC absent
  }

  try {
    const caa = await dns.promises.resolveCaa(apex);
    for (const rec of caa) {
      caaRecords.push(`${rec.critical ? 'critical ' : ''}${rec.issue || rec.issuewild || rec.iodef || 'record'}`);
    }
  } catch {
    // CAA absent
  }

  try {
    const mx = await dns.promises.resolveMx(apex);
    mxCount = mx.length;
  } catch {
    // MX absent
  }

  return { spfRecord, dmarcRecord, caaRecords, mxCount };
}

async function probePath(
  baseOrigin: string,
  pathSuffix: string,
  maxBytes = MAX_PROBE_BODY_BYTES,
  snippetLimit = 1200
): Promise<{ status: number; headers: http.IncomingHttpHeaders; snippet: string }> {
  try {
    const url = validatePublicUrl(`${baseOrigin}${pathSuffix}`);
    const resolved = await resolveSafeTarget(url.hostname);
    const res = await singlePinnedRequest(url, resolved, 'GET', maxBytes, 4000);
    return {
      status: res.statusCode,
      headers: res.headers,
      snippet: snippetLimit > 0 ? res.bodyText.slice(0, snippetLimit) : res.bodyText,
    };
  } catch {
    return { status: 0, headers: {}, snippet: '' };
  }
}

async function probeHead(
  baseOrigin: string,
  pathSuffix: string
): Promise<{ status: number; headers: http.IncomingHttpHeaders }> {
  try {
    const url = validatePublicUrl(`${baseOrigin}${pathSuffix}`);
    const resolved = await resolveSafeTarget(url.hostname);
    const res = await singlePinnedRequest(url, resolved, 'HEAD', 2048, 3500);
    return { status: res.statusCode, headers: res.headers };
  } catch {
    return { status: 0, headers: {} };
  }
}

async function checkCorsCredentialsReflection(
  targetUrl: URL,
  resolved: ResolvedTarget
): Promise<{
  checked: boolean;
  vulnerable: boolean;
  acao?: string;
  acac?: string;
}> {
  const probeOrigin = 'https://untrusted-origin-check.example';
  try {
    const res = await singlePinnedRequest(targetUrl, resolved, 'GET', 8192, 3500, {
      Origin: probeOrigin,
    });
    const rawAcao = res.headers['access-control-allow-origin'];
    const rawAcac = res.headers['access-control-allow-credentials'];
    const acao = (Array.isArray(rawAcao) ? rawAcao[0] : rawAcao || '').trim();
    const acac = (Array.isArray(rawAcac) ? rawAcac[0] : rawAcac || '').trim();
    const reflectsUntrusted = acao === probeOrigin || acao.toLowerCase() === 'null';
    const allowsCredentials = acac.toLowerCase() === 'true';
    return {
      checked: true,
      vulnerable: allowsCredentials && reflectsUntrusted,
      acao: acao || undefined,
      acac: acac || undefined,
    };
  } catch {
    return { checked: false, vulnerable: false };
  }
}

function redactSecretValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('-----BEGIN')) {
    return '[PRIVATE KEY BLOCK REDACTED]';
  }
  const uriMatch = trimmed.match(/^([a-z0-9+.-]+:\/\/[^:/\s'"]+):([^@\s'"]+)@(.+)$/i);
  if (uriMatch) {
    return `${uriMatch[1]}:***@${uriMatch[3]}`;
  }
  if (trimmed.length <= 12) {
    return `${trimmed.slice(0, 3)}***`;
  }
  return `${trimmed.slice(0, 6)}***${trimmed.slice(-4)}`;
}

interface RedactedSecretMatch {
  kind: string;
  redacted: string;
  source: string;
}

function scanJsTextForPrivateSecrets(text: string, sourceLabel: string): RedactedSecretMatch[] {
  const matches: RedactedSecretMatch[] = [];
  const seen = new Set<string>();
  const addMatch = (kind: string, raw: string) => {
    const redacted = redactSecretValue(raw);
    const key = `${kind}:${redacted}`;
    if (!seen.has(key)) {
      seen.add(key);
      matches.push({ kind, redacted, source: sourceLabel });
    }
  };

  const patterns: { kind: string; regex: RegExp }[] = [
    { kind: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/g },
    { kind: 'Stripe Secret / Restricted Key', regex: /\b(?:sk_live|rk_live)_[0-9A-Za-z]{20,}\b/g },
    { kind: 'Supabase Secret Key', regex: /\bsb_secret_[0-9A-Za-z_-]{20,}\b/g },
    {
      kind: 'PEM Private Key Block',
      regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/g,
    },
    { kind: 'GitHub Personal Access Token', regex: /\b(?:ghp_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{40,})\b/g },
    { kind: 'Slack API Token', regex: /\bxox[baprs]-[0-9A-Za-z-]{20,}\b/g },
    {
      kind: 'Database Credential URI',
      regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^/\s:'"]+:[^/\s@'"]{4,}@[^\s'"`)]+/gi,
    },
  ];

  for (const { kind, regex } of patterns) {
    for (const m of text.matchAll(regex)) {
      addMatch(kind, m[0]);
    }
  }

  // Check JWTs specifically for Supabase service_role claims
  for (const m of text.matchAll(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g)) {
    try {
      const payloadSegment = m[0].split('.')[1];
      const decoded = Buffer.from(payloadSegment, 'base64url').toString('utf8');
      if (/"role"\s*:\s*"service_role"/i.test(decoded)) {
        addMatch('Supabase Service Role JWT', m[0]);
      }
    } catch {
      // Ignore malformed base64 segments
    }
  }

  return matches;
}

function summarizeHeaders(headers: http.IncomingHttpHeaders): Record<string, string> {
  const keys = [
    'strict-transport-security',
    'content-security-policy',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'permissions-policy',
    'server',
    'x-powered-by',
  ];
  const out: Record<string, string> = {};
  for (const k of keys) {
    const val = headers[k];
    if (typeof val === 'string') out[k] = val;
    else if (Array.isArray(val)) out[k] = val.join(', ');
  }
  return out;
}

function computeChanges(prev: ScanSnapshot | undefined, curr: ScanSnapshot): string[] {
  if (!prev) {
    return ['Initial baseline security snapshot recorded.'];
  }
  const changes: string[] = [];
  if (prev.statusCode !== curr.statusCode) {
    changes.push(`HTTP response status changed from ${prev.statusCode} to ${curr.statusCode}.`);
  }
  if (prev.tlsValidTo !== curr.tlsValidTo && curr.tlsValidTo) {
    changes.push(`TLS certificate validity updated (new expiration: ${curr.tlsValidTo}).`);
  }
  if (prev.tlsProtocol !== curr.tlsProtocol && curr.tlsProtocol) {
    changes.push(`TLS protocol changed from ${prev.tlsProtocol || 'none'} to ${curr.tlsProtocol}.`);
  }

  const headerKeys = [
    'strict-transport-security',
    'content-security-policy',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'permissions-policy',
  ];
  for (const h of headerKeys) {
    const before = prev.headers[h];
    const after = curr.headers[h];
    if (!before && after) {
      changes.push(`Security header added: ${h}`);
    } else if (before && !after) {
      changes.push(`Security header removed: ${h}`);
    } else if (before !== after) {
      changes.push(`Security header modified: ${h}`);
    }
  }

  if (prev.spfPresent !== curr.spfPresent) {
    changes.push(curr.spfPresent ? 'DNS SPF record added.' : 'DNS SPF record removed.');
  }
  if (prev.dmarcPresent !== curr.dmarcPresent) {
    changes.push(curr.dmarcPresent ? 'DNS DMARC record added.' : 'DNS DMARC record removed.');
  }
  if (prev.caaPresent !== curr.caaPresent) {
    changes.push(curr.caaPresent ? 'DNS CAA record added.' : 'DNS CAA record removed.');
  }

  const newExposed = curr.exposedPaths.filter((p) => !prev.exposedPaths.includes(p));
  for (const p of newExposed) {
    changes.push(`New sensitive public exposure detected at ${p}.`);
  }
  const fixedExposed = prev.exposedPaths.filter((p) => !curr.exposedPaths.includes(p));
  for (const p of fixedExposed) {
    changes.push(`Previously exposed path ${p} is no longer publicly accessible.`);
  }

  return changes.length > 0 ? changes : ['No observable security configuration changes since previous scan.'];
}

export async function runPassiveWebsiteScan(
  targetUrlInput: string,
  previousSnapshot?: ScanSnapshot
): Promise<EngineScanOutput> {
  try {
    const parsedUrl = validatePublicUrl(targetUrlInput);
    const fetchRes = await safeFetchWithRedirects(parsedUrl);
    const finalOrigin = `${fetchRes.finalUrl.protocol}//${fetchRes.finalUrl.host}`;
    const finalHostname = fetchRes.finalUrl.hostname;
    const resolvedForFinal = await resolveSafeTarget(finalHostname);

    const findings: DetectedFindingDraft[] = [];

    // 1. HTTPS & TLS
    const tlsItems: CategoryCheckItem[] = [];
    let tlsInfo: TlsInspection = { available: false, authorized: false };
    const isHttps = fetchRes.finalUrl.protocol === 'https:';

    if (isHttps) {
      tlsInfo = await inspectTlsCertificate(finalHostname, resolvedForFinal);
      tlsItems.push({
        key: 'https_enabled',
        label: 'HTTPS Transport',
        status: 'pass',
        summary: `Website served over HTTPS (${fetchRes.finalUrl.toString()})`,
        evidence: `Final URL scheme: https:// · Resolved IP: ${fetchRes.resolvedIp}`,
      });

      if (!tlsInfo.available) {
        tlsItems.push({
          key: 'tls_handshake',
          label: 'TLS Certificate Verification',
          status: 'inconclusive',
          summary: 'TLS inspection could not be completed on port 443.',
          evidence: tlsInfo.error || 'Handshake failed or timed out on port 443',
          detectionMethod: 'TLS Handshake Inspection (Port 443)',
        });
        findings.push({
          ruleKey: 'tls_handshake_failed',
          category: 'https_tls',
          title: 'TLS handshake inspection could not be completed',
          severity: 'High',
          confidence: 'Medium',
          affectedResource: `${finalHostname}:443`,
          detectionMethod: 'TLS Handshake Inspection (Port 443)',
          whatDetected: 'TEKORA could not complete a direct TLS handshake inspection on port 443.',
          whyMatters: 'Certificate expiration and cipher verification could not be confirmed.',
          evidence: tlsInfo.error || 'TLS handshake timeout or connection closed on port 443',
          remediation: 'Verify port 443 reachability, firewall rules, and TLS listener configuration.',
        });
      } else {
        if (!tlsInfo.authorized) {
          tlsItems.push({
            key: 'tls_trust',
            label: 'Certificate Trust & Validity',
            status: 'fail',
            summary: `Certificate trust verification failed (${tlsInfo.authorizationError || 'untrusted'})`,
            evidence: `Issuer: ${tlsInfo.issuer || 'Unknown'} · Error: ${tlsInfo.authorizationError || 'Untrusted chain'}`,
            detectionMethod: 'X.509 Certificate Chain Validation',
          });
          findings.push({
            ruleKey: 'tls_untrusted_certificate',
            category: 'https_tls',
            title: 'Untrusted or invalid TLS certificate chain',
            severity: 'Critical',
            confidence: 'High',
            affectedResource: `${finalHostname}:443`,
            detectionMethod: 'X.509 Certificate Chain Validation',
            whatDetected: `The TLS certificate presented by ${finalHostname} failed trust validation.`,
            whyMatters: 'Browsers block access with full-page security warnings when a certificate is self-signed, expired, or missing intermediate chains.',
            evidence: `Authorization error: ${tlsInfo.authorizationError || 'Untrusted'} · Subject: ${tlsInfo.subject} · Issuer: ${tlsInfo.issuer}`,
            remediation: 'Install a valid certificate issued by a trusted Certificate Authority including all intermediate certificates.',
          });
        } else {
          tlsItems.push({
            key: 'tls_trust',
            label: 'Certificate Trust & Validity',
            status: 'pass',
            summary: `Trusted certificate issued by ${tlsInfo.issuer}`,
            evidence: `Subject: ${tlsInfo.subject} · SAN: ${tlsInfo.subjectAltName || finalHostname}`,
            detectionMethod: 'X.509 Certificate Chain Validation',
          });
        }

        const days = tlsInfo.daysRemaining ?? 0;
        if (days < 0) {
          tlsItems.push({
            key: 'tls_expiry',
            label: 'Certificate Expiration',
            status: 'fail',
            summary: `TLS certificate expired ${Math.abs(days)} days ago.`,
            evidence: `Valid to: ${tlsInfo.validTo}`,
            detectionMethod: 'X.509 Certificate Validity Inspection',
          });
          findings.push({
            ruleKey: 'tls_certificate_expired',
            category: 'https_tls',
            title: 'TLS certificate has expired',
            severity: 'Critical',
            confidence: 'High',
            affectedResource: `${finalHostname}:443`,
            detectionMethod: 'X.509 Certificate Validity Inspection',
            whatDetected: `The TLS certificate expired on ${tlsInfo.validTo}.`,
            whyMatters: 'Users visiting the site receive immediate browser warnings blocking access and eroding client trust.',
            evidence: `Certificate Valid To: ${tlsInfo.validTo} (${days} days remaining)`,
            remediation: 'Renew and deploy a new TLS certificate immediately and verify automated renewal (e.g., ACME/Let’s Encrypt).',
          });
        } else if (days <= 14) {
          tlsItems.push({
            key: 'tls_expiry',
            label: 'Certificate Expiration',
            status: 'fail',
            summary: `Certificate expires in ${days} days.`,
            evidence: `Valid to: ${tlsInfo.validTo}`,
            detectionMethod: 'X.509 Certificate Validity Inspection',
          });
          findings.push({
            ruleKey: 'tls_expiring_soon_critical',
            category: 'https_tls',
            title: `TLS certificate expires in ${days} days`,
            severity: 'High',
            confidence: 'High',
            affectedResource: `${finalHostname}:443`,
            detectionMethod: 'X.509 Certificate Validity Inspection',
            whatDetected: `The active TLS certificate expires within 14 days (${tlsInfo.validTo}).`,
            whyMatters: 'If automatic renewal fails, the website will go offline for HTTPS visitors once expired.',
            evidence: `Certificate Valid To: ${tlsInfo.validTo} (${days} days remaining)`,
            remediation: 'Confirm automated certificate renewal is working or renew the certificate manually before expiration.',
          });
        } else if (days <= 30) {
          tlsItems.push({
            key: 'tls_expiry',
            label: 'Certificate Expiration',
            status: 'warning',
            summary: `Certificate expires in ${days} days.`,
            evidence: `Valid to: ${tlsInfo.validTo}`,
            detectionMethod: 'X.509 Certificate Validity Inspection',
          });
          findings.push({
            ruleKey: 'tls_expiring_30d',
            category: 'https_tls',
            title: `TLS certificate expires in ${days} days`,
            severity: 'Medium',
            confidence: 'High',
            affectedResource: `${finalHostname}:443`,
            detectionMethod: 'X.509 Certificate Validity Inspection',
            whatDetected: `The active TLS certificate will expire in ${days} days.`,
            whyMatters: 'Certificates nearing expiration require verification that auto-renewal processes are healthy.',
            evidence: `Certificate Valid To: ${tlsInfo.validTo} (${days} days remaining)`,
            remediation: 'Verify your ACME/certbot renewal job or hosting provider TLS renewal settings.',
          });
        } else {
          tlsItems.push({
            key: 'tls_expiry',
            label: 'Certificate Expiration',
            status: 'pass',
            summary: `Valid for ${days} more days`,
            evidence: `Valid from ${tlsInfo.validFrom} to ${tlsInfo.validTo}`,
            detectionMethod: 'X.509 Certificate Validity Inspection',
          });
        }

        const proto = tlsInfo.protocol || '';
        if (proto === 'TLSv1' || proto === 'TLSv1.1') {
          tlsItems.push({
            key: 'tls_protocol',
            label: 'TLS Protocol Version',
            status: 'warning',
            summary: `Legacy protocol negotiated (${proto})`,
            evidence: `Negotiated protocol: ${proto} · Cipher: ${tlsInfo.cipher || 'unknown'}`,
            detectionMethod: 'TLS Protocol Negotiation Inspection',
          });
          findings.push({
            ruleKey: 'tls_legacy_protocol',
            category: 'https_tls',
            title: `Deprecated TLS protocol (${proto}) negotiated`,
            severity: 'Medium',
            confidence: 'High',
            affectedResource: `${finalHostname}:443`,
            detectionMethod: 'TLS Protocol Negotiation Inspection',
            whatDetected: `The server negotiated ${proto}, which is deprecated by modern security standards.`,
            whyMatters: 'TLS 1.0 and 1.1 contain known cryptographic weaknesses and are rejected by modern browsers.',
            evidence: `Negotiated TLS version: ${proto} · Cipher: ${tlsInfo.cipher || 'N/A'}`,
            remediation: 'Disable TLS 1.0 and TLS 1.1 on your web server or CDN and enforce TLS 1.2 and TLS 1.3.',
          });
        } else {
          tlsItems.push({
            key: 'tls_protocol',
            label: 'TLS Protocol Version',
            status: 'pass',
            summary: `Modern TLS negotiated (${proto || 'TLSv1.2+'})`,
            evidence: `Protocol: ${proto || 'TLSv1.2+'} · Cipher: ${tlsInfo.cipher || 'Negotiated'}`,
            detectionMethod: 'TLS Protocol Negotiation Inspection',
          });
        }
      }

      const redirectCheck = await checkHttpToHttpsRedirect(finalHostname);
      if (redirectCheck.redirectsToHttps || fetchRes.httpRedirectedToHttps) {
        tlsItems.push({
          key: 'http_redirect',
          label: 'HTTP to HTTPS Redirect',
          status: 'pass',
          summary: 'Plaintext HTTP requests redirect to HTTPS.',
          evidence: redirectCheck.detail,
          detectionMethod: 'HTTP Port 80 Redirect Probe',
        });
      } else if (redirectCheck.status === 'inconclusive') {
        tlsItems.push({
          key: 'http_redirect',
          label: 'HTTP to HTTPS Redirect',
          status: 'inconclusive',
          summary: 'Port 80 HTTP probe could not complete (port closed or timed out).',
          evidence: redirectCheck.detail,
          detectionMethod: 'HTTP Port 80 Redirect Probe',
        });
      } else {
        tlsItems.push({
          key: 'http_redirect',
          label: 'HTTP to HTTPS Redirect',
          status: 'warning',
          summary: 'Plaintext HTTP did not redirect cleanly to HTTPS.',
          evidence: redirectCheck.detail,
          detectionMethod: 'HTTP Port 80 Redirect Probe',
        });
        findings.push({
          ruleKey: 'missing_http_https_redirect',
          category: 'https_tls',
          title: 'HTTP does not automatically redirect to HTTPS',
          severity: 'Low',
          confidence: 'Medium',
          affectedResource: `http://${finalHostname}/`,
          detectionMethod: 'HTTP Port 80 Redirect Probe',
          whatDetected: 'Requests over unencrypted HTTP did not return an immediate redirect to HTTPS.',
          whyMatters: 'Users typing the domain without https:// may briefly connect over unencrypted HTTP.',
          evidence: redirectCheck.detail,
          remediation: 'Configure a permanent 301 redirect from port 80 (HTTP) to port 443 (HTTPS).',
        });
      }
    } else {
      tlsItems.push({
        key: 'https_enabled',
        label: 'HTTPS Transport',
        status: 'fail',
        summary: 'Website loaded over unencrypted HTTP.',
        evidence: `Final URL: ${fetchRes.finalUrl.toString()} (Status ${fetchRes.statusCode})`,
        detectionMethod: 'HTTP Transport Scheme Inspection',
      });
      tlsItems.push({
        key: 'tls_trust',
        label: 'Certificate Trust & Validity',
        status: 'not_applicable',
        summary: 'Not applicable because site loaded over plaintext HTTP.',
        evidence: 'HTTPS transport not active on target URL',
        detectionMethod: 'X.509 Certificate Chain Validation',
      });
      findings.push({
        ruleKey: 'https_not_enforced',
        category: 'https_tls',
        title: 'Website is served over unencrypted HTTP',
        severity: 'Critical',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'HTTP Transport Scheme Inspection',
        whatDetected: 'The target URL resolved and served content over plaintext HTTP without upgrading to HTTPS.',
        whyMatters: 'Traffic between visitors and the server is unencrypted and vulnerable to interception or tampering.',
        evidence: `Final URL after redirects: ${fetchRes.finalUrl.toString()} · HTTP status: ${fetchRes.statusCode}`,
        remediation: 'Provision a TLS certificate on port 443 and redirect all HTTP traffic to HTTPS.',
      });
    }

    // 2. Security Headers
    const headerItems: CategoryCheckItem[] = [];
    const h = fetchRes.headers;

    const hsts = typeof h['strict-transport-security'] === 'string' ? h['strict-transport-security'] : '';
    if (!isHttps) {
      headerItems.push({
        key: 'hsts',
        label: 'Strict-Transport-Security (HSTS)',
        status: 'not_applicable',
        summary: 'HSTS is not applicable over plaintext HTTP connections.',
        evidence: 'Target response served over HTTP; enable HTTPS first',
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    } else if (!hsts) {
      headerItems.push({
        key: 'hsts',
        label: 'Strict-Transport-Security (HSTS)',
        status: 'warning',
        summary: 'HSTS header is missing.',
        evidence: 'Header strict-transport-security: not present in response',
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
      findings.push({
        ruleKey: 'missing_hsts',
        category: 'security_headers',
        title: 'Missing Strict-Transport-Security (HSTS) header',
        severity: 'Medium',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Response Header Analysis',
        whatDetected: 'The HTTPS response does not include a Strict-Transport-Security header.',
        whyMatters: 'Without HSTS, browsers do not remember to force HTTPS on future visits, leaving an opportunity for SSL-stripping downgrade attacks.',
        evidence: `HTTP ${fetchRes.statusCode} response from ${fetchRes.finalUrl.toString()} lacked Strict-Transport-Security.`,
        remediation: 'Add header: Strict-Transport-Security: max-age=31536000; includeSubDomains',
      });
    } else {
      headerItems.push({
        key: 'hsts',
        label: 'Strict-Transport-Security (HSTS)',
        status: 'pass',
        summary: 'HSTS header configured.',
        evidence: `strict-transport-security: ${hsts}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    }

    const csp = typeof h['content-security-policy'] === 'string' ? h['content-security-policy'] : '';
    if (!csp) {
      headerItems.push({
        key: 'csp',
        label: 'Content-Security-Policy (CSP)',
        status: 'warning',
        summary: 'Content-Security-Policy header is missing.',
        evidence: 'Header content-security-policy: not present in response',
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
      findings.push({
        ruleKey: 'missing_csp',
        category: 'security_headers',
        title: 'Missing Content-Security-Policy (CSP) header',
        severity: 'Medium',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Response Header Analysis',
        whatDetected: 'No Content-Security-Policy header was returned on the primary document.',
        whyMatters: 'CSP significantly reduces the impact of Cross-Site Scripting (XSS) by restricting which scripts and resources browsers can load.',
        evidence: `HTTP ${fetchRes.statusCode} response from ${fetchRes.finalUrl.toString()} lacked Content-Security-Policy.`,
        remediation: 'Define a Content-Security-Policy header tailored to your trusted script, style, and image origins.',
      });
    } else if (csp.includes("'unsafe-inline'") && csp.includes('script-src')) {
      headerItems.push({
        key: 'csp',
        label: 'Content-Security-Policy (CSP)',
        status: 'warning',
        summary: "CSP present but allows 'unsafe-inline' scripts.",
        evidence: `content-security-policy: ${csp.slice(0, 220)}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
      findings.push({
        ruleKey: 'weak_csp_unsafe_inline',
        category: 'security_headers',
        title: "Content-Security-Policy allows 'unsafe-inline' scripts",
        severity: 'Low',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Response Header Analysis',
        whatDetected: "The site sets a Content-Security-Policy, but includes 'unsafe-inline' in script directives.",
        whyMatters: "Allowing 'unsafe-inline' weakens XSS protection because injected inline scripts may still execute.",
        evidence: `content-security-policy: ${csp.slice(0, 280)}`,
        remediation: "Replace 'unsafe-inline' with cryptographic nonces or hashes for inline scripts.",
      });
    } else {
      headerItems.push({
        key: 'csp',
        label: 'Content-Security-Policy (CSP)',
        status: 'pass',
        summary: 'CSP header is active.',
        evidence: `content-security-policy: ${csp.slice(0, 220)}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    }

    const xcto = typeof h['x-content-type-options'] === 'string' ? h['x-content-type-options'] : '';
    if (xcto.toLowerCase() !== 'nosniff') {
      headerItems.push({
        key: 'xcto',
        label: 'X-Content-Type-Options',
        status: 'warning',
        summary: 'Missing X-Content-Type-Options: nosniff header.',
        evidence: `x-content-type-options: ${xcto || 'not present'}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
      findings.push({
        ruleKey: 'missing_x_content_type_options',
        category: 'security_headers',
        title: 'Missing X-Content-Type-Options: nosniff header',
        severity: 'Low',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Response Header Analysis',
        whatDetected: 'The server did not send X-Content-Type-Options: nosniff.',
        whyMatters: 'Without nosniff, older browsers may MIME-sniff files and execute non-script uploads as executable scripts.',
        evidence: `x-content-type-options header value: ${xcto || 'absent'}`,
        remediation: 'Add header: X-Content-Type-Options: nosniff to all HTTP responses.',
      });
    } else {
      headerItems.push({
        key: 'xcto',
        label: 'X-Content-Type-Options',
        status: 'pass',
        summary: 'MIME-type sniffing protection enabled.',
        evidence: `x-content-type-options: ${xcto}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    }

    const xfo = typeof h['x-frame-options'] === 'string' ? h['x-frame-options'] : '';
    const hasFrameAncestors = csp.toLowerCase().includes('frame-ancestors');
    if (!xfo && !hasFrameAncestors) {
      headerItems.push({
        key: 'clickjacking',
        label: 'Clickjacking Protection',
        status: 'warning',
        summary: 'Neither X-Frame-Options nor CSP frame-ancestors is set.',
        evidence: 'x-frame-options: absent · csp frame-ancestors: absent',
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
      findings.push({
        ruleKey: 'missing_frame_protection',
        category: 'security_headers',
        title: 'Missing clickjacking protection (X-Frame-Options / frame-ancestors)',
        severity: 'Low',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Response Header Analysis',
        whatDetected: 'The page can be embedded inside third-party iframes because neither X-Frame-Options nor CSP frame-ancestors is present.',
        whyMatters: 'Attackers can embed sensitive pages inside hidden iframes to trick users into unintended clicks (clickjacking).',
        evidence: `x-frame-options: absent · content-security-policy: ${csp ? 'present without frame-ancestors' : 'absent'}`,
        remediation: "Set X-Frame-Options: SAMEORIGIN or add frame-ancestors 'self' to your Content-Security-Policy.",
      });
    } else {
      headerItems.push({
        key: 'clickjacking',
        label: 'Clickjacking Protection',
        status: 'pass',
        summary: 'Framing restrictions configured.',
        evidence: xfo ? `x-frame-options: ${xfo}` : 'Protected via CSP frame-ancestors directive',
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    }

    const refPol = typeof h['referrer-policy'] === 'string' ? h['referrer-policy'] : '';
    if (!refPol) {
      headerItems.push({
        key: 'referrer',
        label: 'Referrer-Policy',
        status: 'info',
        summary: 'Referrer-Policy header not explicitly defined.',
        evidence: 'referrer-policy: absent',
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
      findings.push({
        ruleKey: 'missing_referrer_policy',
        category: 'security_headers',
        title: 'Referrer-Policy header not configured',
        severity: 'Informational',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Response Header Analysis',
        whatDetected: 'No Referrer-Policy header was returned by the server.',
        whyMatters: 'Explicit referrer policies prevent sensitive URL paths or query tokens from leaking to third-party sites on navigation.',
        evidence: 'referrer-policy: absent in HTTP response headers',
        remediation: 'Add header: Referrer-Policy: strict-origin-when-cross-origin',
      });
    } else {
      headerItems.push({
        key: 'referrer',
        label: 'Referrer-Policy',
        status: 'pass',
        summary: `Referrer-Policy set to ${refPol}`,
        evidence: `referrer-policy: ${refPol}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    }

    const xPoweredBy = typeof h['x-powered-by'] === 'string' ? h['x-powered-by'] : '';
    if (xPoweredBy) {
      headerItems.push({
        key: 'tech_disclosure',
        label: 'Technology Banner Disclosure',
        status: 'info',
        summary: `Server exposes X-Powered-By: ${xPoweredBy}`,
        evidence: `x-powered-by: ${xPoweredBy}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
      findings.push({
        ruleKey: 'x_powered_by_disclosure',
        category: 'security_headers',
        title: `Technology stack disclosed via X-Powered-By (${xPoweredBy})`,
        severity: 'Informational',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Response Header Analysis',
        whatDetected: `The HTTP response includes an X-Powered-By header revealing "${xPoweredBy}".`,
        whyMatters: 'Exposing framework or runtime versions helps automated scanners target known framework vulnerabilities.',
        evidence: `x-powered-by: ${xPoweredBy}`,
        remediation: 'Remove or suppress the X-Powered-By response header in your web server or framework middleware.',
      });
    }

    // Passive Technology Version & Evidence-Based Known Advisory Inspection
    const serverHeader = typeof h['server'] === 'string' ? h['server'].trim() : '';
    const serverHasVersion = /\b[a-z0-9._-]+\/\d+(?:\.\d+)+/i.test(serverHeader);
    if (serverHasVersion) {
      headerItems.push({
        key: 'server_version_disclosure',
        label: 'Server Version Banner',
        status: 'info',
        summary: `Server header discloses exact version (${serverHeader})`,
        evidence: `server: ${serverHeader}`,
        detectionMethod: 'Passive HTTP Server Header Inspection',
      });
      findings.push({
        ruleKey: 'server_version_disclosure',
        category: 'security_headers',
        title: `Web server version disclosed in Server header (${serverHeader})`,
        severity: 'Low',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTTP Server Header Inspection',
        whatDetected: `The HTTP Server response header advertises "${serverHeader}".`,
        whyMatters: 'Publicly advertising exact server software versions assists automated scanners looking for version-specific exploits.',
        evidence: `server: ${serverHeader}`,
        remediation: 'Disable server version tokens (e.g., server_tokens off in Nginx or ServerTokens Prod in Apache).',
      });
    }

    const genMatch = fetchRes.bodyText.match(
      /<meta[^>]+name=["']generator["'][^>]+content=["']([^"']{2,120})["']/i
    );
    const generatorVal = genMatch ? genMatch[1].trim() : '';
    if (generatorVal) {
      headerItems.push({
        key: 'meta_generator_disclosure',
        label: 'HTML Meta Generator Disclosure',
        status: 'info',
        summary: `HTML meta generator identifies: ${generatorVal}`,
        evidence: `<meta name="generator" content="${generatorVal}">`,
        detectionMethod: 'Passive HTML Meta Tag Inspection',
      });
      findings.push({
        ruleKey: 'meta_generator_disclosure',
        category: 'security_headers',
        title: `CMS or framework disclosed via HTML generator tag (${generatorVal})`,
        severity: 'Informational',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive HTML Meta Tag Inspection',
        whatDetected: `The landing HTML includes a generator meta tag naming "${generatorVal}".`,
        whyMatters: 'Knowing your CMS and version helps attackers pick automated attack scripts designed for that software.',
        evidence: `<meta name="generator" content="${generatorVal}">`,
        remediation: 'Keep the CMS updated and suppress the public generator meta tag in templates or theme settings.',
      });
    }

    // Known Vulnerability Intelligence (strictly when exact version is passively observed)
    const passiveBannerSignals = [serverHeader, xPoweredBy, generatorVal].filter(Boolean).join(' | ');
    const matchedAdvisories: {
      product: string;
      observedVersion: string;
      severity: 'High' | 'Medium';
      advisory: string;
      remediation: string;
    }[] = [];

    const parseSemver = (vStr: string): [number, number, number] | null => {
      const m = vStr.match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
      if (!m) return null;
      return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
    };
    const versionLt = (a: [number, number, number], b: [number, number, number]) => {
      for (let i = 0; i < 3; i++) {
        if (a[i] < b[i]) return true;
        if (a[i] > b[i]) return false;
      }
      return false;
    };

    const apacheMatch = serverHeader.match(/\bApache\/(\d+\.\d+\.\d+)/i);
    if (apacheMatch) {
      const v = parseSemver(apacheMatch[1]);
      if (v && versionLt(v, [2, 4, 58])) {
        matchedAdvisories.push({
          product: 'Apache HTTP Server',
          observedVersion: apacheMatch[1],
          severity: v[0] === 2 && v[1] === 4 && (v[2] === 49 || v[2] === 50) ? 'High' : 'Medium',
          advisory:
            v[0] === 2 && v[1] === 4 && (v[2] === 49 || v[2] === 50)
              ? 'Apache HTTP Server 2.4.49/2.4.50 are subject to critical path traversal CVEs (CVE-2021-41773 / CVE-2021-42013).'
              : `Apache/${apacheMatch[1]} is behind modern 2.4.58+ security baseline releases covering multiple HTTP request-smuggling and memory-safety advisories.`,
          remediation: 'Upgrade Apache HTTP Server to the latest maintained 2.4.x release or verify vendor security backports.',
        });
      }
    }

    const nginxMatch = serverHeader.match(/\bnginx\/(\d+\.\d+\.\d+)/i);
    if (nginxMatch) {
      const v = parseSemver(nginxMatch[1]);
      if (v && versionLt(v, [1, 24, 0])) {
        matchedAdvisories.push({
          product: 'nginx',
          observedVersion: nginxMatch[1],
          severity: 'Medium',
          advisory: `nginx/${nginxMatch[1]} is older than current supported branches and misses upstream security fixes (such as DNS resolver/HTTP2 hardening in newer releases).`,
          remediation: 'Update nginx to a currently supported mainline/stable branch and confirm distro security updates are applied.',
        });
      }
    }

    const phpMatch = passiveBannerSignals.match(/\bPHP\/(\d+\.\d+(?:\.\d+)?)/i);
    if (phpMatch) {
      const v = parseSemver(phpMatch[1]);
      if (v && (v[0] < 8 || (v[0] === 8 && v[1] < 1))) {
        matchedAdvisories.push({
          product: 'PHP Runtime',
          observedVersion: phpMatch[1],
          severity: 'High',
          advisory: `PHP ${phpMatch[1]} has reached security end-of-life and no longer receives upstream security patches.`,
          remediation: 'Upgrade the application runtime to a currently supported PHP 8.2+ release.',
        });
      }
    }

    const wpMatch = generatorVal.match(/\bWordPress\s+(\d+\.\d+(?:\.\d+)?)/i);
    if (wpMatch) {
      const v = parseSemver(wpMatch[1]);
      if (v && versionLt(v, [6, 4, 0])) {
        matchedAdvisories.push({
          product: 'WordPress Core',
          observedVersion: wpMatch[1],
          severity: 'Medium',
          advisory: `WordPress ${wpMatch[1]} is an older release branch behind modern security maintenance updates.`,
          remediation: 'Upgrade WordPress Core, plugins, and themes to the latest supported release and test backups first.',
        });
      }
    }

    if (matchedAdvisories.length > 0) {
      for (const adv of matchedAdvisories) {
        headerItems.push({
          key: `vuln_intel_${adv.product.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
          label: `Vulnerability Intelligence (${adv.product})`,
          status: 'warning',
          summary: `${adv.product} ${adv.observedVersion} matches published outdated/security advisory.`,
          evidence: `Observed banner: "${passiveBannerSignals}" · Reference: ${adv.advisory}`,
          detectionMethod: 'Passive Banner Version Intelligence Lookup',
        });
        findings.push({
          ruleKey: 'known_vuln_advisory',
          category: 'security_headers',
          title: `Outdated software version banner observed: ${adv.product} ${adv.observedVersion}`,
          severity: adv.severity,
          confidence: 'Medium',
          affectedResource: fetchRes.finalUrl.toString(),
          detectionMethod: 'Passive Banner Version Intelligence Lookup',
          whatDetected: `Passive inspection observed ${adv.product} ${adv.observedVersion}. ${adv.advisory}`,
          whyMatters: 'Running unpatched or end-of-life server software exposes websites to publicly documented attacks unless vendor security backports are actively maintained.',
          evidence: `Observed version banner(s): ${passiveBannerSignals}\nAdvisory: ${adv.advisory}`,
          remediation: adv.remediation,
        });
      }
    } else if (serverHasVersion || Boolean(xPoweredBy) || Boolean(generatorVal)) {
      headerItems.push({
        key: 'known_vuln_intel',
        label: 'Known Vulnerability Intelligence',
        status: 'pass',
        summary: 'Observed technology banners did not match tracked critical EOL/CVE version ranges.',
        evidence: `Observed signals: ${passiveBannerSignals}`,
        detectionMethod: 'Passive Banner Version Intelligence Lookup',
      });
    } else {
      headerItems.push({
        key: 'known_vuln_intel',
        label: 'Known Vulnerability Intelligence',
        status: 'info',
        summary: 'No explicit software version banners were exposed for passive version matching.',
        evidence: 'Server, X-Powered-By, and HTML meta generator headers did not disclose version numbers.',
        detectionMethod: 'Passive Banner Version Intelligence Lookup',
      });
    }

    // Permissions-Policy header visibility check
    const permPolicy = typeof h['permissions-policy'] === 'string' ? h['permissions-policy'].trim() : '';
    if (permPolicy) {
      headerItems.push({
        key: 'permissions_policy',
        label: 'Permissions-Policy',
        status: 'pass',
        summary: 'Permissions-Policy browser feature restrictions configured.',
        evidence: `permissions-policy: ${permPolicy.slice(0, 180)}`,
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    } else {
      headerItems.push({
        key: 'permissions_policy',
        label: 'Permissions-Policy',
        status: 'info',
        summary: 'Permissions-Policy header not configured.',
        evidence: 'permissions-policy: absent in HTTP response headers',
        detectionMethod: 'Passive HTTP Response Header Analysis',
      });
    }

    // Passive CORS origin reflection + credentials check
    const corsCheck = await checkCorsCredentialsReflection(fetchRes.finalUrl, resolvedForFinal);
    if (corsCheck.vulnerable) {
      headerItems.push({
        key: 'cors_policy',
        label: 'Cross-Origin Resource Sharing (CORS)',
        status: 'fail',
        summary: `Server reflects untrusted Origin (${corsCheck.acao}) with Access-Control-Allow-Credentials: true.`,
        evidence: `Origin probe -> Access-Control-Allow-Origin: ${corsCheck.acao} · Access-Control-Allow-Credentials: ${corsCheck.acac}`,
        detectionMethod: 'Passive CORS Origin Reflection Check',
      });
      findings.push({
        ruleKey: 'cors_arbitrary_origin_credentials',
        category: 'security_headers',
        title: 'CORS allows arbitrary cross-site origins with credentials',
        severity: 'High',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'Passive CORS Origin Reflection Check',
        whatDetected: `The server echoed an untrusted test Origin (${corsCheck.acao}) alongside Access-Control-Allow-Credentials: true.`,
        whyMatters: 'Any third-party website visited by a logged-in user can make authenticated requests and read private responses from this origin.',
        evidence: `Probe Origin: https://untrusted-origin-check.example -> Access-Control-Allow-Origin: ${corsCheck.acao}, Access-Control-Allow-Credentials: ${corsCheck.acac}`,
        remediation: 'Restrict Access-Control-Allow-Origin to an explicit allowlist of trusted domains instead of dynamically echoing the request Origin header.',
      });
    } else if (corsCheck.checked) {
      headerItems.push({
        key: 'cors_policy',
        label: 'Cross-Origin Resource Sharing (CORS)',
        status: 'pass',
        summary: corsCheck.acao
          ? `CORS origin policy restricted (${corsCheck.acao}).`
          : 'No permissive credentialed CORS reflection detected.',
        evidence: corsCheck.acao
          ? `Access-Control-Allow-Origin: ${corsCheck.acao}`
          : 'Untrusted Origin header was not reflected with credentials',
        detectionMethod: 'Passive CORS Origin Reflection Check',
      });
    } else {
      headerItems.push({
        key: 'cors_policy',
        label: 'Cross-Origin Resource Sharing (CORS)',
        status: 'inconclusive',
        summary: 'CORS origin reflection check could not complete.',
        evidence: 'CORS pre-flight/origin probe timed out or closed',
        detectionMethod: 'Passive CORS Origin Reflection Check',
      });
    }

    // Insecure http:// form action on HTTPS pages
    if (isHttps) {
      const insecureFormMatch = fetchRes.bodyText.match(/<form\b[^>]*\baction=["'](http:\/\/[^"'>\s]+)["']/i);
      if (insecureFormMatch) {
        headerItems.push({
          key: 'insecure_form_action',
          label: 'HTML Form Transport Security',
          status: 'fail',
          summary: `HTML form submits over plaintext HTTP (${insecureFormMatch[1].slice(0, 80)}).`,
          evidence: `<form action="${insecureFormMatch[1].slice(0, 120)}"> on HTTPS page`,
          detectionMethod: 'Passive HTML Form Action Inspection',
        });
        findings.push({
          ruleKey: 'insecure_http_form_action',
          category: 'security_headers',
          title: 'HTTPS page contains a form submitting over unencrypted HTTP',
          severity: 'High',
          confidence: 'High',
          affectedResource: fetchRes.finalUrl.toString(),
          detectionMethod: 'Passive HTML Form Action Inspection',
          whatDetected: `Although the page loads over HTTPS, an HTML <form> points to plaintext "${insecureFormMatch[1].slice(0, 100)}".`,
          whyMatters: 'Data typed into that form can be intercepted or tampered with on public networks before reaching the server.',
          evidence: `Detected form action="${insecureFormMatch[1].slice(0, 140)}" inside ${fetchRes.finalUrl.toString()}`,
          remediation: 'Update every <form action="..."> URL to use https:// or a relative path served over HTTPS.',
        });
      } else {
        headerItems.push({
          key: 'insecure_form_action',
          label: 'HTML Form Transport Security',
          status: 'pass',
          summary: 'No plaintext http:// form submission targets detected on landing page.',
          evidence: 'Scanned landing HTML for <form action="http://..."> attributes',
          detectionMethod: 'Passive HTML Form Action Inspection',
        });
      }
    }

    // 3. DNS Security Configuration
    const dnsItems: CategoryCheckItem[] = [];
    const dnsSec = await inspectDnsSecurity(finalHostname);

    if (dnsSec.spfRecord) {
      dnsItems.push({
        key: 'dns_spf',
        label: 'SPF Email Authentication',
        status: 'pass',
        summary: 'SPF TXT record published.',
        evidence: dnsSec.spfRecord,
        detectionMethod: 'Passive DNS TXT Lookup',
      });
    } else {
      dnsItems.push({
        key: 'dns_spf',
        label: 'SPF Email Authentication',
        status: 'warning',
        summary: 'No SPF TXT record detected on domain.',
        evidence: `No TXT record starting with v=spf1 on ${finalHostname.replace(/^www\./i, '')}`,
        detectionMethod: 'Passive DNS TXT Lookup',
      });
      findings.push({
        ruleKey: 'dns_missing_spf',
        category: 'dns_config',
        title: 'Missing DNS SPF record',
        severity: 'Low',
        confidence: 'High',
        affectedResource: finalHostname.replace(/^www\./i, ''),
        detectionMethod: 'Passive DNS TXT Lookup',
        whatDetected: 'No Sender Policy Framework (SPF) TXT record was found for this domain.',
        whyMatters: 'Without SPF, receiving mail servers cannot verify which servers are authorized to send email for your domain, increasing spoofing risk.',
        evidence: `DNS TXT lookup for ${finalHostname.replace(/^www\./i, '')} returned no v=spf1 record.`,
        remediation: 'Publish a DNS TXT record specifying authorized mail senders (e.g., v=spf1 include:_spf.yourmail.com ~all).',
      });
    }

    if (dnsSec.dmarcRecord) {
      const isMonitorOnly = /p=none/i.test(dnsSec.dmarcRecord);
      dnsItems.push({
        key: 'dns_dmarc',
        label: 'DMARC Policy',
        status: isMonitorOnly ? 'info' : 'pass',
        summary: isMonitorOnly ? 'DMARC record present (monitoring mode p=none).' : 'DMARC enforcement record active.',
        evidence: dnsSec.dmarcRecord,
        detectionMethod: 'Passive DNS TXT Lookup (_dmarc)',
      });
      if (isMonitorOnly) {
        findings.push({
          ruleKey: 'dns_dmarc_monitor_only',
          category: 'dns_config',
          title: 'DMARC policy is set to monitoring only (p=none)',
          severity: 'Informational',
          confidence: 'High',
          affectedResource: `_dmarc.${finalHostname.replace(/^www\./i, '')}`,
          detectionMethod: 'Passive DNS TXT Lookup (_dmarc)',
          whatDetected: 'A DMARC record exists, but its policy is p=none, meaning unauthenticated emails are not quarantined or rejected.',
          whyMatters: 'Moving DMARC from p=none to quarantine or reject prevents domain impersonation and phishing.',
          evidence: dnsSec.dmarcRecord,
          remediation: 'Once legitimate mail flows are verified, tighten the DMARC policy to p=quarantine or p=reject.',
        });
      }
    } else {
      dnsItems.push({
        key: 'dns_dmarc',
        label: 'DMARC Policy',
        status: 'warning',
        summary: 'No DMARC record found.',
        evidence: `_dmarc.${finalHostname.replace(/^www\./i, '')} TXT lookup returned no v=DMARC1 record`,
        detectionMethod: 'Passive DNS TXT Lookup (_dmarc)',
      });
      findings.push({
        ruleKey: 'dns_missing_dmarc',
        category: 'dns_config',
        title: 'Missing DNS DMARC record',
        severity: 'Medium',
        confidence: 'High',
        affectedResource: `_dmarc.${finalHostname.replace(/^www\./i, '')}`,
        detectionMethod: 'Passive DNS TXT Lookup (_dmarc)',
        whatDetected: 'No DMARC TXT record was found at _dmarc for this domain.',
        whyMatters: 'DMARC instructs receiving mail servers how to handle spoofed emails claiming to come from your client’s domain.',
        evidence: `DNS TXT query for _dmarc.${finalHostname.replace(/^www\./i, '')} returned no record.`,
        remediation: 'Add a TXT record at _dmarc.yourdomain.com starting with v=DMARC1; p=quarantine; rua=mailto:security@yourdomain.com',
      });
    }

    if (dnsSec.caaRecords.length > 0) {
      dnsItems.push({
        key: 'dns_caa',
        label: 'CAA Certificate Restriction',
        status: 'pass',
        summary: `${dnsSec.caaRecords.length} CAA record(s) restricting certificate issuance.`,
        evidence: dnsSec.caaRecords.join(' · '),
        detectionMethod: 'Passive DNS CAA Lookup',
      });
    } else {
      dnsItems.push({
        key: 'dns_caa',
        label: 'CAA Certificate Restriction',
        status: 'info',
        summary: 'No DNS CAA records published.',
        evidence: `CAA lookup on ${finalHostname.replace(/^www\./i, '')} returned 0 records`,
        detectionMethod: 'Passive DNS CAA Lookup',
      });
    }

    // 4. Publicly Exposed Resources
    const exposureItems: CategoryCheckItem[] = [];
    const exposedPaths: string[] = [];
    const sourceMapsExposed: string[] = [];

    const backupPaths = ['/backup.zip', '/backup.sql', '/db.sql', '/dump.sql'];
    const [
      envProbe,
      gitProbe,
      securityTxtProbe,
      phpinfoProbe,
      swaggerProbe,
      openapiProbe,
      wpUsersProbe,
      robotsProbe,
      ...backupHeadProbes
    ] = await Promise.all([
      probePath(finalOrigin, '/.env'),
      probePath(finalOrigin, '/.git/HEAD'),
      probePath(finalOrigin, '/.well-known/security.txt'),
      probePath(finalOrigin, '/phpinfo.php'),
      probePath(finalOrigin, '/swagger.json'),
      probePath(finalOrigin, '/openapi.json'),
      probePath(finalOrigin, '/wp-json/wp/v2/users'),
      probePath(finalOrigin, '/robots.txt'),
      ...backupPaths.map((bp) => probeHead(finalOrigin, bp)),
    ]);

    const looksLikeEnv =
      envProbe.status === 200 &&
      !/<html|<!doctype/i.test(envProbe.snippet) &&
      /^[A-Z0-9_]+\s*=/m.test(envProbe.snippet);
    if (looksLikeEnv) {
      exposedPaths.push('/.env');
      exposureItems.push({
        key: 'exposed_env',
        label: 'Environment File Exposure (/.env)',
        status: 'fail',
        summary: 'Publicly accessible .env file detected!',
        evidence: `GET ${finalOrigin}/.env returned HTTP 200 with environment variable key-value syntax.`,
        detectionMethod: 'Passive Public Resource Probe',
      });
      findings.push({
        ruleKey: 'public_env_file_exposed',
        category: 'public_exposure',
        title: 'Sensitive .env configuration file is publicly accessible',
        severity: 'Critical',
        confidence: 'High',
        affectedResource: `${finalOrigin}/.env`,
        detectionMethod: 'Passive Public Resource Probe',
        whatDetected: 'A request to /.env returned HTTP 200 with plaintext environment key-value definitions.',
        whyMatters: 'Exposed .env files frequently leak database passwords, API keys, and session secrets.',
        evidence: `GET ${finalOrigin}/.env -> HTTP 200 (non-HTML key=value payload detected)`,
        remediation: 'Block public access to dotfiles in your web server config, delete /.env from the web root, and rotate all exposed secrets immediately.',
      });
    } else if (envProbe.status === 0) {
      exposureItems.push({
        key: 'exposed_env',
        label: 'Environment File Exposure (/.env)',
        status: 'inconclusive',
        summary: 'Probe for /.env could not be completed (request timed out or dropped).',
        evidence: `GET ${finalOrigin}/.env -> connection closed or timed out`,
        detectionMethod: 'Passive Public Resource Probe',
      });
    } else {
      exposureItems.push({
        key: 'exposed_env',
        label: 'Environment File Exposure (/.env)',
        status: 'pass',
        summary: 'No publicly accessible .env file detected.',
        evidence: `GET ${finalOrigin}/.env -> HTTP ${envProbe.status}`,
        detectionMethod: 'Passive Public Resource Probe',
      });
    }

    const looksLikeGit = gitProbe.status === 200 && /^ref:\s*refs\//i.test(gitProbe.snippet.trim());
    if (looksLikeGit) {
      exposedPaths.push('/.git/HEAD');
      exposureItems.push({
        key: 'exposed_git',
        label: 'Git Repository Exposure (/.git/HEAD)',
        status: 'fail',
        summary: 'Publicly accessible .git repository metadata detected!',
        evidence: `GET ${finalOrigin}/.git/HEAD returned HTTP 200 starting with "ref: refs/".`,
        detectionMethod: 'Passive Public Resource Probe',
      });
      findings.push({
        ruleKey: 'public_git_exposed',
        category: 'public_exposure',
        title: 'Publicly accessible .git repository metadata',
        severity: 'Critical',
        confidence: 'High',
        affectedResource: `${finalOrigin}/.git/HEAD`,
        detectionMethod: 'Passive Public Resource Probe',
        whatDetected: 'The .git directory is readable over HTTP, exposing repository metadata and potentially full source history.',
        whyMatters: 'Attackers can reconstruct proprietary source code, internal endpoints, and historical credentials from exposed .git directories.',
        evidence: `GET ${finalOrigin}/.git/HEAD -> HTTP 200 (${gitProbe.snippet.slice(0, 60).trim()})`,
        remediation: 'Remove the .git folder from the public document root and block access to /.git/* at the web server or CDN layer.',
      });
    } else if (gitProbe.status === 0) {
      exposureItems.push({
        key: 'exposed_git',
        label: 'Git Repository Exposure (/.git/HEAD)',
        status: 'inconclusive',
        summary: 'Probe for /.git/HEAD could not be completed (timed out or blocked).',
        evidence: `GET ${finalOrigin}/.git/HEAD -> connection closed or timed out`,
        detectionMethod: 'Passive Public Resource Probe',
      });
    } else {
      exposureItems.push({
        key: 'exposed_git',
        label: 'Git Repository Exposure (/.git/HEAD)',
        status: 'pass',
        summary: 'No publicly accessible .git directory detected.',
        evidence: `GET ${finalOrigin}/.git/HEAD -> HTTP ${gitProbe.status}`,
        detectionMethod: 'Passive Public Resource Probe',
      });
    }

    // Backup archive / SQL dump probes (HEAD first, confirm non-HTML if 200)
    const exposedBackups: string[] = [];
    for (let i = 0; i < backupPaths.length; i++) {
      const bp = backupPaths[i];
      const headRes = backupHeadProbes[i];
      if (headRes.status !== 200) continue;
      const ctype = String(headRes.headers['content-type'] || '').toLowerCase();
      const clen = Number(headRes.headers['content-length'] || 0);
      if (ctype.includes('text/html') || ctype.includes('xhtml')) continue;
      if (clen > 0 && clen <= 100) continue;
      // Confirm with lightweight 1KB GET to rule out custom HTML soft-404s
      const confirmGet = await probePath(finalOrigin, bp, 1024, 512);
      const bodyLower = confirmGet.snippet.trim().toLowerCase();
      if (confirmGet.status === 200 && !bodyLower.startsWith('<!doctype') && !bodyLower.startsWith('<html')) {
        const isZip = bp.endsWith('.zip') && (confirmGet.snippet.startsWith('PK') || ctype.includes('zip') || ctype.includes('octet-stream'));
        const isSql =
          bp.endsWith('.sql') &&
          (/(?:CREATE\s+TABLE|INSERT\s+INTO|DROP\s+TABLE|--\s*MySQL|--\s*PostgreSQL|pg_dump)/i.test(confirmGet.snippet) ||
            ctype.includes('sql') ||
            ctype.includes('octet-stream'));
        if (isZip || isSql) {
          exposedBackups.push(bp);
          exposedPaths.push(bp);
        }
      }
    }

    if (exposedBackups.length > 0) {
      exposureItems.push({
        key: 'exposed_backups',
        label: 'Backup Archive & SQL Dump Probes',
        status: 'fail',
        summary: `Public backup or database dump accessible (${exposedBackups.join(', ')}).`,
        evidence: `Confirmed HTTP 200 non-HTML backup payload at ${finalOrigin}${exposedBackups[0]}`,
        detectionMethod: 'Passive HEAD/GET Backup File Probe',
      });
      findings.push({
        ruleKey: 'public_backup_archive_exposed',
        category: 'public_exposure',
        title: `Publicly downloadable database dump or backup archive (${exposedBackups[0]})`,
        severity: 'Critical',
        confidence: 'High',
        affectedResource: `${finalOrigin}${exposedBackups[0]}`,
        detectionMethod: 'Passive HEAD/GET Backup File Probe',
        whatDetected: `A backup or database dump file responded HTTP 200 at ${exposedBackups.join(', ')}.`,
        whyMatters: 'Public backup archives and SQL dumps expose complete customer records, password hashes, and application source code.',
        evidence: `HEAD/GET ${finalOrigin}${exposedBackups[0]} returned HTTP 200 with verifiable backup/SQL signatures`,
        remediation: 'Delete backup archives and SQL dumps from public web directories immediately, store backups offline or in private encrypted storage, and rotate exposed credentials.',
      });
    } else {
      exposureItems.push({
        key: 'exposed_backups',
        label: 'Backup Archive & SQL Dump Probes',
        status: 'pass',
        summary: 'No common backup archives or SQL dumps exposed on root paths.',
        evidence: `Checked ${backupPaths.join(', ')} -> none publicly downloadable`,
        detectionMethod: 'Passive HEAD Backup File Probe',
      });
    }

    // phpinfo.php check
    const looksLikePhpInfo =
      phpinfoProbe.status === 200 &&
      (/<title>\s*phpinfo\(\)\s*<\/title>/i.test(phpinfoProbe.snippet) || /PHP Version\s*\d/i.test(phpinfoProbe.snippet));
    if (looksLikePhpInfo) {
      exposedPaths.push('/phpinfo.php');
      exposureItems.push({
        key: 'exposed_phpinfo',
        label: 'PHP Diagnostics Exposure (/phpinfo.php)',
        status: 'fail',
        summary: 'Publicly readable phpinfo() diagnostics page detected.',
        evidence: `GET ${finalOrigin}/phpinfo.php -> HTTP 200 matching phpinfo() signature`,
        detectionMethod: 'Passive Public Resource Probe',
      });
      findings.push({
        ruleKey: 'public_phpinfo_exposed',
        category: 'public_exposure',
        title: 'Publicly accessible phpinfo() diagnostics page',
        severity: 'High',
        confidence: 'High',
        affectedResource: `${finalOrigin}/phpinfo.php`,
        detectionMethod: 'Passive Public Resource Probe',
        whatDetected: 'The server exposes /phpinfo.php displaying detailed PHP configuration, filesystem paths, and environment variables.',
        whyMatters: 'phpinfo() pages frequently reveal database credentials, internal server paths, and exact extension versions to attackers.',
        evidence: `GET ${finalOrigin}/phpinfo.php returned HTTP 200 containing PHP Version diagnostics`,
        remediation: 'Delete phpinfo.php from production web directories immediately.',
      });
    }

    // Swagger / OpenAPI spec exposure check
    const apiDocCandidates = [
      { path: '/swagger.json', probe: swaggerProbe },
      { path: '/openapi.json', probe: openapiProbe },
    ];
    const exposedApiDocs: string[] = [];
    for (const candidate of apiDocCandidates) {
      if (
        candidate.probe.status === 200 &&
        !/<html|<!doctype/i.test(candidate.probe.snippet) &&
        (candidate.probe.snippet.includes('"openapi"') || candidate.probe.snippet.includes('"swagger"')) &&
        candidate.probe.snippet.includes('"paths"')
      ) {
        exposedApiDocs.push(candidate.path);
        exposedPaths.push(candidate.path);
      }
    }
    if (exposedApiDocs.length > 0) {
      exposureItems.push({
        key: 'exposed_api_docs',
        label: 'OpenAPI / Swagger Specification',
        status: 'warning',
        summary: `Public API schema exposed at ${exposedApiDocs.join(', ')}.`,
        evidence: `GET ${finalOrigin}${exposedApiDocs[0]} -> HTTP 200 JSON specification`,
        detectionMethod: 'Passive Public Resource Probe',
      });
      findings.push({
        ruleKey: 'public_api_docs_exposed',
        category: 'public_exposure',
        title: `Public API specification schema exposed (${exposedApiDocs[0]})`,
        severity: 'Medium',
        confidence: 'High',
        affectedResource: `${finalOrigin}${exposedApiDocs[0]}`,
        detectionMethod: 'Passive Public Resource Probe',
        whatDetected: `The server serves an unauthenticated OpenAPI/Swagger JSON document at ${exposedApiDocs.join(', ')}.`,
        whyMatters: 'Publicly exposed API specifications map every internal, admin, or unauthenticated endpoint for automated attackers.',
        evidence: `GET ${finalOrigin}${exposedApiDocs[0]} returned HTTP 200 containing OpenAPI paths`,
        remediation: 'Require authentication or restrict Swagger/OpenAPI JSON documentation to internal or VPN networks in production.',
      });
    }

    // WordPress user enumeration endpoint check
    const wpUsersExposed =
      wpUsersProbe.status === 200 &&
      !/<html|<!doctype/i.test(wpUsersProbe.snippet) &&
      wpUsersProbe.snippet.trim().startsWith('[') &&
      wpUsersProbe.snippet.includes('"slug"') &&
      wpUsersProbe.snippet.includes('"name"');
    if (wpUsersExposed) {
      exposedPaths.push('/wp-json/wp/v2/users');
      exposureItems.push({
        key: 'wp_users_enum',
        label: 'WordPress User REST Endpoint',
        status: 'warning',
        summary: 'WordPress REST API publicly lists account usernames.',
        evidence: `GET ${finalOrigin}/wp-json/wp/v2/users -> HTTP 200 user array`,
        detectionMethod: 'Passive Public Resource Probe',
      });
      findings.push({
        ruleKey: 'wordpress_user_enum_exposed',
        category: 'public_exposure',
        title: 'WordPress REST API exposes author/admin usernames',
        severity: 'Low',
        confidence: 'High',
        affectedResource: `${finalOrigin}/wp-json/wp/v2/users`,
        detectionMethod: 'Passive Public Resource Probe',
        whatDetected: 'The WordPress REST API endpoint /wp-json/wp/v2/users returns a public list of user login slugs.',
        whyMatters: 'Exposed administrator usernames make targeted password-guessing and phishing attacks significantly easier.',
        evidence: `GET ${finalOrigin}/wp-json/wp/v2/users returned HTTP 200 JSON array with slug and name fields`,
        remediation: 'Restrict /wp-json/wp/v2/users to authenticated requests or disable unused REST user enumeration routes.',
      });
    }

    // robots.txt sensitive path hints (informational visibility)
    if (robotsProbe.status === 200 && /disallow:/i.test(robotsProbe.snippet)) {
      const interestingDisallows = robotsProbe.snippet
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => /^disallow:\s*\//i.test(line))
        .map((line) => line.replace(/^disallow:\s*/i, '').trim())
        .filter((p) => /admin|backup|config|db|sql|env|private|internal|dashboard|api/i.test(p))
        .slice(0, 5);
      exposureItems.push({
        key: 'robots_txt',
        label: 'robots.txt Path Hints',
        status: 'info',
        summary:
          interestingDisallows.length > 0
            ? `robots.txt lists sensitive-looking disallowed paths (${interestingDisallows.join(', ')}).`
            : 'robots.txt published without sensitive path hints.',
        evidence:
          interestingDisallows.length > 0
            ? `Sensitive Disallow entries observed: ${interestingDisallows.join(', ')}`
            : `GET ${finalOrigin}/robots.txt -> HTTP 200`,
        detectionMethod: 'Passive robots.txt Inspection',
      });
    }

    // Directory listing signature check on main response
    const hasDirListing =
      /<title>\s*Index of \//i.test(fetchRes.bodyText) ||
      /<h1>\s*Index of \//i.test(fetchRes.bodyText);
    if (hasDirListing) {
      exposedPaths.push('/');
      exposureItems.push({
        key: 'dir_listing',
        label: 'Directory Listing Exposure',
        status: 'fail',
        summary: 'Web server directory indexing appears enabled.',
        evidence: 'HTML body contains "Index of /" directory listing pattern.',
        detectionMethod: 'HTTP Response Body Signature Check',
      });
      findings.push({
        ruleKey: 'directory_listing_enabled',
        category: 'public_exposure',
        title: 'Directory listing is enabled on web server',
        severity: 'Medium',
        confidence: 'High',
        affectedResource: fetchRes.finalUrl.toString(),
        detectionMethod: 'HTTP Response Body Signature Check',
        whatDetected: 'The web server returned an automated "Index of /" file directory listing.',
        whyMatters: 'Directory listings allow anyone to browse backup files, assets, and internal folder structures.',
        evidence: `Response from ${fetchRes.finalUrl.toString()} matched "Index of /" HTML signature.`,
        remediation: 'Disable autoindex / directory browsing in Nginx (autoindex off;) or Apache (Options -Indexes).',
      });
    } else {
      exposureItems.push({
        key: 'dir_listing',
        label: 'Directory Listing Exposure',
        status: 'pass',
        summary: 'No open directory index detected on landing path.',
        evidence: 'Landing response does not expose a directory index.',
        detectionMethod: 'HTTP Response Body Signature Check',
      });
    }

    // Observable JS source map + private secret leak + Firebase/Supabase config check
    const leakedSecrets: RedactedSecretMatch[] = [];
    for (const inlineMatch of fetchRes.bodyText.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      if (inlineMatch[1] && inlineMatch[1].trim().length > 10) {
        leakedSecrets.push(...scanJsTextForPrivateSecrets(inlineMatch[1], 'inline HTML <script>'));
      }
    }

    let clientBackendSignals: string[] = [];
    const checkClientBackendHints = (text: string) => {
      if (/firebaseapp\.com|firebaseConfig|initializeApp\s*\(/i.test(text) && !clientBackendSignals.includes('Firebase')) {
        clientBackendSignals.push('Firebase');
      }
      if (/\.supabase\.co\b/i.test(text) && !clientBackendSignals.includes('Supabase')) {
        clientBackendSignals.push('Supabase');
      }
    };
    checkClientBackendHints(fetchRes.bodyText);

    const scriptMatches = Array.from(
      fetchRes.bodyText.matchAll(/<script[^>]+src=["']([^"']+\.js(?:\?[^"']*)?)["']/gi)
    ).slice(0, 3);

    const scriptFetches = await Promise.all(
      scriptMatches.map(async (match) => {
        try {
          const scriptUrl = new URL(match[1], fetchRes.finalUrl.toString());
          if (scriptUrl.origin !== finalOrigin) return null;
          const probe = await probePath(
            finalOrigin,
            `${scriptUrl.pathname}${scriptUrl.search}`,
            300_000,
            0
          );
          return { scriptUrl, probe };
        } catch {
          return null;
        }
      })
    );

    for (const item of scriptFetches) {
      if (!item || item.probe.status !== 200 || !item.probe.snippet) continue;
      const { scriptUrl, probe } = item;
      leakedSecrets.push(...scanJsTextForPrivateSecrets(probe.snippet, scriptUrl.pathname));
      checkClientBackendHints(probe.snippet);

      const mapMatch = probe.snippet.match(/\/\/[#@]\s*sourceMappingURL=([^\s'"]+\.map)/i);
      if (mapMatch) {
        try {
          const mapUrl = new URL(mapMatch[1], scriptUrl.toString());
          if (mapUrl.origin === finalOrigin) {
            const mapProbe = await probePath(finalOrigin, mapUrl.pathname);
            if (mapProbe.status === 200 && mapProbe.snippet.includes('"mappings"')) {
              sourceMapsExposed.push(mapUrl.pathname);
            }
          }
        } catch {
          // Ignore malformed sourcemap URL
        }
      }
    }

    if (leakedSecrets.length > 0) {
      const uniqueSummary = leakedSecrets
        .slice(0, 5)
        .map((s) => `${s.kind} (${s.redacted}) in ${s.source}`)
        .join('; ');
      exposureItems.push({
        key: 'js_secret_leaks',
        label: 'Frontend Secret & Key Leak Inspection',
        status: 'fail',
        summary: `Private secret pattern detected in public client code (${leakedSecrets[0].kind}).`,
        evidence: uniqueSummary,
        detectionMethod: 'Static Client JS & Inline Script Inspection',
      });
      findings.push({
        ruleKey: 'public_js_secret_exposed',
        category: 'public_exposure',
        title: `Private credential or secret key leaked in public client bundle (${leakedSecrets[0].kind})`,
        severity: 'Critical',
        confidence: 'High',
        affectedResource: `${finalOrigin} (${leakedSecrets[0].source})`,
        detectionMethod: 'Static Client JS & Inline Script Inspection',
        whatDetected: `Static inspection of public HTML/JavaScript found ${leakedSecrets.length} private secret pattern(s): ${uniqueSummary}.`,
        whyMatters: 'Private keys, admin tokens, and database URLs embedded in frontend bundles can be extracted by any visitor to gain full administrative or database access.',
        evidence: `Redacted matches: ${uniqueSummary}`,
        remediation: 'Remove private keys immediately from client-side code, move privileged operations to server-side API routes, and rotate every exposed key or credential right away.',
      });
    } else {
      exposureItems.push({
        key: 'js_secret_leaks',
        label: 'Frontend Secret & Key Leak Inspection',
        status: 'pass',
        summary: 'No private backend keys or credential URIs detected in sampled client scripts.',
        evidence: `Inspected inline scripts and ${scriptMatches.length} same-origin JS bundle(s); zero private key patterns found.`,
        detectionMethod: 'Static Client JS & Inline Script Inspection',
      });
    }

    if (clientBackendSignals.length > 0) {
      exposureItems.push({
        key: 'client_backend_config',
        label: 'Client Backend Rules Advisory',
        status: 'info',
        summary: `${clientBackendSignals.join(' & ')} client config detected — verify database security rules enforce role/plan limits.`,
        evidence: `Detected client SDK signals: ${clientBackendSignals.join(', ')} (client keys are public by design; security relies on server/database rules).`,
        detectionMethod: 'Static Client JS & Inline Script Inspection',
      });
    }

    if (sourceMapsExposed.length > 0) {
      exposureItems.push({
        key: 'source_maps',
        label: 'JavaScript Source Maps',
        status: 'warning',
        summary: `Observable source map exposed at ${sourceMapsExposed[0]}`,
        evidence: `HTTP 200 valid source map JSON at ${finalOrigin}${sourceMapsExposed[0]}`,
        detectionMethod: 'Static Asset SourceMap Inspection',
      });
      findings.push({
        ruleKey: 'public_source_maps_exposed',
        category: 'public_exposure',
        title: 'Production JavaScript source maps are publicly accessible',
        severity: 'Low',
        confidence: 'High',
        affectedResource: `${finalOrigin}${sourceMapsExposed[0]}`,
        detectionMethod: 'Static Asset SourceMap Inspection',
        whatDetected: `Publicly readable source map files were detected (${sourceMapsExposed.join(', ')}).`,
        whyMatters: 'Source maps reconstruct original unminified frontend source code, component structure, and comments.',
        evidence: `Script reference led to HTTP 200 source map containing "mappings" at ${sourceMapsExposed[0]}`,
        remediation: 'Disable public .map generation in production builds or restrict .map access to internal error-tracking tools.',
      });
    } else if (scriptMatches.length === 0) {
      exposureItems.push({
        key: 'source_maps',
        label: 'JavaScript Source Maps',
        status: 'not_applicable',
        summary: 'No external JavaScript script tags found in initial HTML response.',
        evidence: '0 same-origin .js script tags observed on landing HTML',
        detectionMethod: 'Static Asset SourceMap Inspection',
      });
    } else {
      exposureItems.push({
        key: 'source_maps',
        label: 'JavaScript Source Maps',
        status: 'pass',
        summary: 'No publicly accessible JS source maps detected in sampled scripts.',
        evidence: `Sampled ${scriptMatches.length} same-origin script(s); no public .map exposures confirmed.`,
        detectionMethod: 'Static Asset SourceMap Inspection',
      });
    }

    const secTxtValid =
      securityTxtProbe.status === 200 && /Contact:/i.test(securityTxtProbe.snippet);
    exposureItems.push({
      key: 'security_txt',
      label: 'security.txt Disclosure Policy',
      status: secTxtValid ? 'pass' : 'info',
      summary: secTxtValid
        ? 'security.txt file present at /.well-known/security.txt.'
        : 'No /.well-known/security.txt contact policy published.',
      evidence: `GET ${finalOrigin}/.well-known/security.txt -> HTTP ${securityTxtProbe.status || 0}`,
    });

    // 5. Cookie Security Attributes
    const cookieItems: CategoryCheckItem[] = [];
    if (fetchRes.setCookieHeaders.length === 0) {
      cookieItems.push({
        key: 'cookies_none',
        label: 'Response Cookie Attributes',
        status: 'not_applicable',
        summary: 'No Set-Cookie headers were issued on unauthenticated landing request.',
        evidence: 'Set-Cookie headers: 0 observed',
        detectionMethod: 'HTTP Set-Cookie Header Inspection',
      });
    } else {
      let cookieIssueCount = 0;
      for (const rawCookie of fetchRes.setCookieHeaders) {
        const cookieName = rawCookie.split('=')[0]?.trim() || 'unnamed_cookie';
        const lower = rawCookie.toLowerCase();
        const hasSecure = /;\s*secure\b/.test(lower);
        const hasHttpOnly = /;\s*httponly\b/.test(lower);
        const hasSameSite = /;\s*samesite=(strict|lax|none)\b/.test(lower);

        const missing: string[] = [];
        if (isHttps && !hasSecure) missing.push('Secure');
        if (!hasHttpOnly) missing.push('HttpOnly');
        if (!hasSameSite) missing.push('SameSite');

        if (missing.length > 0) {
          cookieIssueCount++;
          cookieItems.push({
            key: `cookie_${cookieName}`,
            label: `Cookie "${cookieName}"`,
            status: isHttps && !hasSecure ? 'fail' : 'warning',
            summary: `Missing ${missing.join(', ')} attribute(s).`,
            evidence: `Cookie "${cookieName}" attributes observed without: ${missing.join(', ')} (value redacted)`,
            detectionMethod: 'HTTP Set-Cookie Header Inspection',
          });
          findings.push({
            ruleKey: `cookie_missing_flags_${cookieName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`,
            category: 'cookie_security',
            title: `Cookie "${cookieName}" missing ${missing.join(', ')} security attribute(s)`,
            severity: isHttps && !hasSecure ? 'Medium' : 'Low',
            confidence: 'High',
            affectedResource: `${fetchRes.finalUrl.toString()} (Cookie: ${cookieName})`,
            detectionMethod: 'HTTP Set-Cookie Header Inspection',
            whatDetected: `The server set cookie "${cookieName}" without ${missing.join(', ')} flags.`,
            whyMatters: 'Missing Secure, HttpOnly, or SameSite flags increase exposure to session interception, XSS cookie theft, or CSRF.',
            evidence: `Set-Cookie name "${cookieName}" lacked [${missing.join(', ')}] attributes.`,
            remediation: `Update your Set-Cookie configuration for "${cookieName}" to include Secure; HttpOnly; SameSite=Lax (or Strict).`,
          });
        } else {
          cookieItems.push({
            key: `cookie_${cookieName}`,
            label: `Cookie "${cookieName}"`,
            status: 'pass',
            summary: 'Secure, HttpOnly, and SameSite attributes present.',
            evidence: `Cookie "${cookieName}" includes Secure, HttpOnly, and SameSite.`,
            detectionMethod: 'HTTP Set-Cookie Header Inspection',
          });
        }
      }
      if (cookieIssueCount === 0) {
        cookieItems.unshift({
          key: 'cookies_summary',
          label: 'Cookie Hardening Summary',
          status: 'pass',
          summary: `All ${fetchRes.setCookieHeaders.length} observed cookie(s) enforce Secure, HttpOnly, and SameSite.`,
          evidence: `${fetchRes.setCookieHeaders.length} Set-Cookie header(s) verified`,
          detectionMethod: 'HTTP Set-Cookie Header Inspection',
        });
      }
    }

    // 6. Observable Configuration Changes
    const currentSnapshot: ScanSnapshot = {
      finalUrl: fetchRes.finalUrl.toString(),
      statusCode: fetchRes.statusCode,
      tlsProtocol: tlsInfo.protocol,
      tlsIssuer: tlsInfo.issuer,
      tlsValidTo: tlsInfo.validTo,
      tlsDaysRemaining: tlsInfo.daysRemaining,
      tlsAuthorized: tlsInfo.authorized,
      headers: summarizeHeaders(fetchRes.headers),
      spfPresent: Boolean(dnsSec.spfRecord),
      dmarcPresent: Boolean(dnsSec.dmarcRecord),
      caaPresent: dnsSec.caaRecords.length > 0,
      exposedPaths,
      sourceMapsExposed,
    };

    const changesDetected = computeChanges(previousSnapshot, currentSnapshot);
    const hasSignificantChange =
      Boolean(previousSnapshot) &&
      changesDetected.some((c) => !c.startsWith('No observable security configuration changes'));

    const changeItems: CategoryCheckItem[] = changesDetected.map((chg, idx) => ({
      key: `chg_${idx}`,
      label: idx === 0 && !previousSnapshot ? 'Baseline Snapshot' : 'Observed Change',
      status: hasSignificantChange ? 'info' : 'pass',
      summary: chg,
      evidence: `Compared against ${previousSnapshot ? 'previous scan snapshot' : 'initial baseline'}`,
      detectionMethod: 'Baseline Configuration Diffing',
    }));

    const buildCategory = (
      category: CheckCategory,
      title: string,
      items: CategoryCheckItem[]
    ): CategoryAssessment => {
      const passedCount = items.filter((i) => i.status === 'pass').length;
      const issueCount = items.filter((i) => i.status === 'fail' || i.status === 'warning').length;
      const inconclusiveCount = items.filter((i) => i.status === 'inconclusive').length;
      const notApplicableCount = items.filter((i) => i.status === 'not_applicable').length;
      const hasFail = items.some((i) => i.status === 'fail');
      const hasWarn = items.some((i) => i.status === 'warning');
      return {
        category,
        title,
        status: hasFail
          ? 'fail'
          : hasWarn
          ? 'warning'
          : inconclusiveCount > 0 && passedCount === 0
          ? 'inconclusive'
          : items.some((i) => i.status === 'info') && passedCount === 0
          ? 'info'
          : 'pass',
        passedCount,
        issueCount,
        inconclusiveCount,
        notApplicableCount,
        items,
      };
    };

    const categories: CategoryAssessment[] = [
      buildCategory('https_tls', 'HTTPS and TLS', tlsItems),
      buildCategory('security_headers', 'Security Headers', headerItems),
      buildCategory('dns_config', 'DNS Configuration', dnsItems),
      buildCategory('public_exposure', 'Publicly Exposed Resources', exposureItems),
      buildCategory('cookie_security', 'Cookie Security Attributes', cookieItems),
      buildCategory('config_changes', 'Observable Configuration Changes', changeItems),
    ];

    const hasCriticalOrHigh = findings.some((f) => f.severity === 'Critical' || f.severity === 'High');
    const hasMediumOrLow = findings.some((f) => f.severity === 'Medium' || f.severity === 'Low');
    const posture: SecurityPosture = hasCriticalOrHigh
      ? 'Critical'
      : hasMediumOrLow
      ? 'Warning'
      : 'Healthy';

    return {
      status: 'completed',
      posture,
      httpStatusCode: fetchRes.statusCode,
      resolvedIp: fetchRes.resolvedIp,
      categories,
      findings,
      snapshot: currentSnapshot,
      changesDetected,
    };
  } catch (err: any) {
    return {
      status: 'failed',
      errorMessage: err?.message || 'Unable to complete passive scan against target URL.',
      posture: 'Failed',
      categories: [],
      findings: [],
      changesDetected: [],
    };
  }
}
