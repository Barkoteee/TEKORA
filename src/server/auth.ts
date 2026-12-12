import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { loadState, saveState } from './store.ts';
import { Agency, AgencyMembership, PublicUser, Role, User } from '../shared/types.ts';

let cachedFallbackSecret: string | null = null;

function getSessionSecret(): string {
  const configured = process.env.TEKORA_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (supabaseKey) {
    return crypto
      .createHmac('sha256', supabaseKey)
      .update('tekora-session-signing-key-v1')
      .digest('hex');
  }
  if (!cachedFallbackSecret) {
    cachedFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedFallbackSecret;
}

export interface TokenPayload {
  userId: string;
  agencyId: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: {
    user: User;
    agency: Agency;
    membership: AgencyMembership;
    token: string;
    tokenExp: number;
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expectedBuf = Buffer.from(keyHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    isPlatformAdmin: Boolean(user.isPlatformAdmin),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function signSessionToken(userId: string, agencyId: string, ttlHours = 24): string {
  const now = Date.now();
  const payload: TokenPayload = {
    userId,
    agencyId,
    iat: now,
    exp: now + ttlHours * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.userId || !payload.agencyId || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    const state = loadState();
    const tokenDigest = hashToken(token);
    if (state.revokedTokens.some((r) => r.tokenHash === tokenDigest)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function revokeToken(token: string, exp: number) {
  const state = loadState();
  state.revokedTokens.push({ tokenHash: hashToken(token), expiresAt: exp });
  state.revokedTokens = state.revokedTokens.filter((t) => t.expiresAt > Date.now());
  await saveState();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  const state = loadState();
  const user = state.users.find((u) => u.id === payload.userId);
  const agency = state.agencies.find((a) => a.id === payload.agencyId);
  const membership = state.memberships.find(
    (m) => m.userId === payload.userId && m.agencyId === payload.agencyId && m.status === 'active'
  );
  if (!user || !agency || !membership) {
    return res.status(401).json({ error: 'Account or agency access is no longer valid.' });
  }
  req.auth = {
    user,
    agency,
    membership,
    token,
    tokenExp: payload.exp,
  };
  next();
}

export function requireRole(allowedRoles: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.auth.membership.role)) {
      return res.status(403).json({
        error: `This action requires ${allowedRoles.join(' or ')} permissions within your agency.`,
      });
    }
    next();
  };
}

export function requirePlatformAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.auth) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!req.auth.user.isPlatformAdmin) {
    return res.status(403).json({
      error: 'Administrator access required. Public or standard workspace accounts cannot access internal assessment records.',
    });
  }
  next();
}

// Simple sliding-window rate limiter per IP + bucket
const rateBuckets = new Map<string, number[]>();

export function rateLimit(bucket: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucket}:${ip}`;
    const now = Date.now();
    const entries = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (entries.length >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
    }
    entries.push(now);
    rateBuckets.set(key, entries);
    next();
  };
}
