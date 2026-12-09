import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { AuthRole, AuthSessionUser } from '../shared/types.js';

// Runtime-only HMAC secret (never committed, defaults to ephemeral CSPRNG per server boot)
const RUNTIME_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  process.env.AUTH_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

export interface AuthenticatedRequest extends Request {
  authUser?: AuthSessionUser;
}

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPasswordScrypt(password: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function signSessionToken(user: AuthSessionUser, ttlHours = 12): string {
  const exp = Date.now() + ttlHours * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      exp,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', RUNTIME_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): AuthSessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', RUNTIME_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      id: string;
      username: string;
      displayName: string;
      role: AuthRole;
      exp: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (!parsed.id || !parsed.username || !parsed.role) return null;
    return {
      id: parsed.id,
      username: parsed.username,
      displayName: parsed.displayName,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function ensureConfiguredAdminFromEnv(db: DatabaseSync): void {
  const passcode = process.env.OPERATOR_PASSCODE?.trim();
  if (!passcode || passcode.length < 6) return;
  const existing = db.prepare(`SELECT id FROM auth_users WHERE role = 'ADMIN' LIMIT 1`).get();
  if (existing) return;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasswordScrypt(passcode, salt);
  db.prepare(`
    INSERT INTO auth_users (id, username, display_name, role, password_hash, salt, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'USR-ADMIN-ENV',
    'admin',
    'Chief Medical Supply Officer',
    'ADMIN',
    hash,
    salt,
    new Date().toISOString()
  );
}

export function hasAnyAdmin(db: DatabaseSync): boolean {
  const row = db.prepare(`SELECT id FROM auth_users WHERE role = 'ADMIN' LIMIT 1`).get();
  return Boolean(row);
}

export function claimInitialAdmin(
  db: DatabaseSync,
  username: string,
  displayName: string,
  password: string
): { ok: boolean; error?: string; user?: AuthSessionUser; token?: string } {
  if (hasAnyAdmin(db)) {
    return { ok: false, error: 'Initial Admin account has already been claimed. Please sign in.' };
  }
  const cleanUser = username.trim().toLowerCase();
  const cleanDisplay = displayName.trim() || 'Chief Medical Supply Officer';
  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
    return { ok: false, error: 'Username must be 3–32 alphanumeric/dot/underscore characters.' };
  }
  if (!password || password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasswordScrypt(password, salt);
  const id = `USR-ADM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const nowIso = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO auth_users (id, username, display_name, role, password_hash, salt, created_at)
      VALUES (?, ?, ?, 'ADMIN', ?, ?, ?)
    `).run(id, cleanUser, cleanDisplay, hash, salt, nowIso);
  } catch {
    return { ok: false, error: 'Admin claim failed — username already exists.' };
  }
  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'RBAC_ADMIN_CLAIMED',
    cleanDisplay,
    `Initial ADMIN operator account '${cleanUser}' claimed via inline first-run setup.`,
    nowIso
  );
  const user: AuthSessionUser = { id, username: cleanUser, displayName: cleanDisplay, role: 'ADMIN' };
  return { ok: true, user, token: signSessionToken(user) };
}

export function authenticateUser(
  db: DatabaseSync,
  username: string,
  password: string
): { ok: boolean; error?: string; user?: AuthSessionUser; token?: string } {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !password) {
    return { ok: false, error: 'Username and password are required.' };
  }
  const row: any = db
    .prepare(`SELECT id, username, display_name, role, password_hash, salt FROM auth_users WHERE username = ?`)
    .get(cleanUser);
  if (!row || !verifyPasswordScrypt(password, row.salt, row.password_hash)) {
    return { ok: false, error: 'Invalid operator credentials.' };
  }
  const user: AuthSessionUser = {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role as AuthRole,
  };
  return { ok: true, user, token: signSessionToken(user) };
}

export function createOperatorAccount(
  db: DatabaseSync,
  actorName: string,
  input: { username: string; displayName: string; role: AuthRole; password: string }
): { ok: boolean; error?: string; user?: AuthSessionUser } {
  const cleanUser = input.username.trim().toLowerCase();
  const cleanDisplay = input.displayName.trim();
  const allowedRoles: AuthRole[] = ['ADMIN', 'QA_OFFICER', 'AUDITOR'];
  if (!allowedRoles.includes(input.role)) {
    return { ok: false, error: 'Invalid role. Allowed: ADMIN, QA_OFFICER, AUDITOR.' };
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
    return { ok: false, error: 'Username must be 3–32 characters (letters, digits, ._-).' };
  }
  if (!cleanDisplay || cleanDisplay.length < 2) {
    return { ok: false, error: 'Display name is required.' };
  }
  if (!input.password || input.password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasswordScrypt(input.password, salt);
  const id = `USR-${input.role.slice(0, 3)}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const nowIso = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO auth_users (id, username, display_name, role, password_hash, salt, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, cleanUser, cleanDisplay, input.role, hash, salt, nowIso);
  } catch {
    return { ok: false, error: `Username '${cleanUser}' already exists.` };
  }
  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'RBAC_USER_CREATED',
    actorName,
    `Created ${input.role} operator '${cleanUser}' (${cleanDisplay}).`,
    nowIso
  );
  return { ok: true, user: { id, username: cleanUser, displayName: cleanDisplay, role: input.role } };
}

export function listOperators(db: DatabaseSync): (AuthSessionUser & { createdAt: string })[] {
  return (db
    .prepare(`SELECT id, username, display_name, role, created_at FROM auth_users ORDER BY created_at ASC`)
    .all() as any[]).map((r) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    role: r.role as AuthRole,
    createdAt: r.created_at,
  }));
}

export function attachAuthUser(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const user = verifySessionToken(token);
    if (user) {
      req.authUser = user;
    }
  }
  next();
}

export function requireRoles(allowedRoles: AuthRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({
        error: 'Authentication required. Please sign in as an authorized operator in Access Control.',
        code: 'AUTH_REQUIRED',
      });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Access denied for role ${req.authUser.role}. Required role: ${allowedRoles.join(' or ')}.`,
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }
    next();
  };
}
