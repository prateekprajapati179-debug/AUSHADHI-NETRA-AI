import { useState } from 'react';
import { KeyRound, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { AuthSessionUser } from '../../shared/types';
import { claimInitialAdminApi, loginOperatorApi } from '../api';

interface AuthAccessModalProps {
  open: boolean;
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
  currentUser: AuthSessionUser | null;
  reasonPrompt?: string | null;
  onClose: () => void;
  onAuthenticated: (user: AuthSessionUser, token: string) => void;
  onLogout: () => void;
}

export function AuthAccessModal({
  open,
  needsAdminSetup,
  envAdminConfigured,
  currentUser,
  reasonPrompt,
  onClose,
  onAuthenticated,
  onLogout,
}: AuthAccessModalProps) {
  const [username, setUsername] = useState(needsAdminSetup ? 'admin' : '');
  const [displayName, setDisplayName] = useState('Chief Medical Supply Officer');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (needsAdminSetup) {
        const res = await claimInitialAdminApi({ username, displayName, password });
        onAuthenticated(res.user, res.token);
      } else {
        const res = await loginOperatorApi({ username, password });
        onAuthenticated(res.user, res.token);
      }
      setPassword('');
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-cyan-500/40 bg-[#071020] p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
              {needsAdminSetup ? <UserPlus className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
              {needsAdminSetup ? 'First-Run Admin Setup (RBAC)' : 'Operator Sign-In & Role Access'}
            </div>
            <h2 className="mt-1 text-base font-bold text-slate-50">
              {needsAdminSetup
                ? 'Claim Chief Medical Supply Officer Account'
                : currentUser
                  ? `Active Session: ${currentUser.displayName}`
                  : 'Sign In to Authorize Network Actions'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close access dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {reasonPrompt && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            {reasonPrompt}
          </div>
        )}

        {currentUser && !needsAdminSetup && (
          <div className="rounded-lg border border-teal-500/35 bg-teal-500/10 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-300">
                <ShieldCheck className="h-4 w-4" />
                Signed in as {currentUser.username} ({currentUser.role})
              </span>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="rounded border border-slate-700 bg-[#060D1A] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-red-300"
              >
                Sign Out
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Bearer token stored strictly in React session memory (cleared on refresh/sign-out). Sign in below to switch roles.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {needsAdminSetup && (
            <p className="text-slate-400 leading-relaxed">
              No pre-configured operator account exists yet{envAdminConfigured ? '' : ' (`OPERATOR_PASSCODE` unset)'}. Claim the initial <strong className="text-cyan-300">ADMIN</strong> account once; credentials are hashed with <code className="text-slate-200">scrypt</code> and subsequent sign-ups require Admin authorization.
            </p>
          )}

          <label className="block space-y-1">
            <span className="text-slate-400">Operator Username</span>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={needsAdminSetup ? 'admin' : 'e.g. admin or qa_officer'}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          {needsAdminSetup && (
            <label className="block space-y-1">
              <span className="text-slate-400">Officer Display Name</span>
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-slate-400">
              {needsAdminSetup ? 'Passcode / Password (min 8 chars)' : 'Passcode / Password'}
            </span>
            <input
              type="password"
              required
              minLength={needsAdminSetup ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter operator passcode..."
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          {error && <div className="text-xs font-medium text-red-400">{error}</div>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:text-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {submitting
                ? 'Verifying...'
                : needsAdminSetup
                  ? 'Claim ADMIN Account & Sign In'
                  : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
