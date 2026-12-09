import { useCallback, useEffect, useState } from 'react';
import { DatabaseBackup, KeyRound, RotateCcw, Shield, UserPlus } from 'lucide-react';
import type { AuthRole, AuthSessionUser, BackupSnapshotMeta, NetworkOverview } from '../../shared/types';
import {
  createBackupSnapshotApi,
  createOperatorUserApi,
  fetchOperatorUsersApi,
  listBackupSnapshotsApi,
  restoreBackupSnapshotApi,
} from '../api';

interface SecurityBackupsViewProps {
  currentUser: AuthSessionUser | null;
  onOpenAuthModal: (reason?: string) => void;
  onOverviewUpdated: (overview: NetworkOverview) => void;
  busy: boolean;
}

export function SecurityBackupsView({
  currentUser,
  onOpenAuthModal,
  onOverviewUpdated,
  busy,
}: SecurityBackupsViewProps) {
  const [users, setUsers] = useState<(AuthSessionUser & { createdAt: string })[]>([]);
  const [backups, setBackups] = useState<BackupSnapshotMeta[]>([]);
  const [newUser, setNewUser] = useState({
    username: '',
    displayName: '',
    role: 'QA_OFFICER' as AuthRole,
    password: '',
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const loadSecurityData = useCallback(async () => {
    setError(null);
    if (currentUser?.role === 'ADMIN') {
      setLoadingData(true);
      try {
        const [uRes, bRes] = await Promise.all([
          fetchOperatorUsersApi(),
          listBackupSnapshotsApi(),
        ]);
        setUsers(uRes.users);
        setBackups(bRes.backups);
      } catch (err: any) {
        setError(err?.message || 'Unable to load operator directory/backups.');
      } finally {
        setLoadingData(false);
      }
    } else if (currentUser?.role === 'AUDITOR') {
      setLoadingData(true);
      try {
        const bRes = await listBackupSnapshotsApi();
        setBackups(bRes.backups);
      } catch (err: any) {
        setError(err?.message || 'Unable to list snapshots.');
      } finally {
        setLoadingData(false);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    void loadSecurityData();
  }, [loadSecurityData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await createOperatorUserApi(newUser);
      setUsers(res.users);
      setNewUser({ username: '', displayName: '', role: 'QA_OFFICER', password: '' });
      setFeedback(`Created ${res.user.role} account '${res.user.username}'.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to create operator.');
    }
  };

  const handleCreateBackup = async () => {
    setError(null);
    setFeedback(null);
    try {
      const res = await createBackupSnapshotApi();
      setBackups(res.backups);
      setFeedback(`Created SQLite JSON snapshot ${res.snapshot.filename} (SHA-256 ${res.snapshot.sha256.slice(0, 12)}...).`);
    } catch (err: any) {
      setError(err?.message || 'Backup creation failed.');
    }
  };

  const handleRestore = async (filename: string) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await restoreBackupSnapshotApi(filename);
      onOverviewUpdated(res.overview);
      setFeedback(res.message);
    } catch (err: any) {
      setError(err?.message || 'Restore failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Server-Side RBAC · scrypt Password Hashing · In-Memory Bearer Sessions · Path-Confined SQLite Backups
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Security, Operator Access Control &amp; Backups
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Enforces strict least-privilege authorization across transfer approvals, QA holds, physical inventory counts, and system restores.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenAuthModal()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {currentUser ? `Session: ${currentUser.username} (${currentUser.role})` : 'Sign In / Claim Admin'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-4 py-2.5 text-xs text-teal-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Role Permissions Matrix */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Shield className="h-4 w-4 text-cyan-300" />
          Server-Side RBAC Permissions Matrix
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
          <div className="rounded-lg border border-cyan-500/35 bg-[#071020] p-3 space-y-1">
            <div className="font-mono font-bold text-cyan-300">ADMIN (Chief Supply Officer)</div>
            <p className="text-slate-400">
              Full authorization: approve/reject/cancel stock transfers, issue POs, adjust equity weights, manage operators, create/restore database backups.
            </p>
          </div>
          <div className="rounded-lg border border-teal-500/35 bg-[#071020] p-3 space-y-1">
            <div className="font-mono font-bold text-teal-300">QA_OFFICER (Pharmacist / QA Lead)</div>
            <p className="text-slate-400">
              Quarantine/release lots, reconcile physical cycle counts, confirm physical delivery receipt, commit PHC voice transactions. Blocked from approving new transfers or restores.
            </p>
          </div>
          <div className="rounded-lg border border-slate-700 bg-[#071020] p-3 space-y-1">
            <div className="font-mono font-bold text-slate-200">AUDITOR (Compliance Inspector)</div>
            <p className="text-slate-400">
              Read-only inspection of Evidence Vault cryptographic chain, Truth Engine findings, Validation Lab metrics, and backup manifests. All mutating routes return HTTP 403.
            </p>
          </div>
        </div>
      </div>

      {/* Admin User Management & Snapshot Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <UserPlus className="h-4 w-4 text-cyan-300" />
            Operator Directory &amp; Provisioning (ADMIN Only)
          </div>
          {currentUser?.role !== 'ADMIN' ? (
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-4 text-xs text-slate-400 space-y-2">
              <p>Sign in with an ADMIN account to inspect operator accounts or provision QA Officers / Auditors.</p>
              <button
                type="button"
                onClick={() => onOpenAuthModal('ADMIN credentials required to manage RBAC operator accounts.')}
                className="rounded-md bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950"
              >
                Authenticate as ADMIN
              </button>
            </div>
          ) : (
            <>
              <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Username (e.g. qa_lead)"
                  value={newUser.username}
                  onChange={(e) => setNewUser((p) => ({ ...p, username: e.target.value }))}
                  className="rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder="Display Name"
                  value={newUser.displayName}
                  onChange={(e) => setNewUser((p) => ({ ...p, displayName: e.target.value }))}
                  className="rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-slate-100"
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as AuthRole }))}
                  className="rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="QA_OFFICER">QA_OFFICER</option>
                  <option value="AUDITOR">AUDITOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Password (min 8 chars)"
                  value={newUser.password}
                  onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                  className="rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="sm:col-span-2 rounded-lg bg-teal-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                >
                  Create Scrypt-Hashed Operator Account
                </button>
              </form>

              <div className="space-y-1.5 text-xs">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#071020] px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-100">{u.displayName}</span>
                      <span className="ml-2 font-mono text-slate-400">@{u.username}</span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-cyan-300">{u.role}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* SQLite Backup & Restore Panel */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <DatabaseBackup className="h-4 w-4 text-teal-300" />
              SQLite Snapshot Backups &amp; Restore
            </div>
            {currentUser?.role === 'ADMIN' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateBackup()}
                className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
              >
                Create Snapshot Now
              </button>
            )}
          </div>

          {!currentUser || (currentUser.role !== 'ADMIN' && currentUser.role !== 'AUDITOR') ? (
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-4 text-xs text-slate-400">
              Sign in as ADMIN or AUDITOR to view and restore SHA-256 verified SQLite snapshots.
            </div>
          ) : loadingData ? (
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-4 text-xs text-slate-400">
              Loading snapshot manifests from server storage...
            </div>
          ) : backups.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-4 text-xs text-slate-400">
              No snapshots created yet. Click &ldquo;Create Snapshot Now&rdquo; to archive full inventory, batches, audit logs, and Evidence Vault state inside the server snapshot directory (<code className="text-slate-300">/backups</code> locally, or ephemeral <code className="text-slate-300">/tmp</code> on Vercel serverless).
            </div>
          ) : (
            <div className="space-y-2 text-xs max-h-72 overflow-y-auto pr-1">
              {backups.map((b) => (
                <div
                  key={b.filename}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#071020] p-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-cyan-300 truncate">{b.filename}</div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {(b.sizeBytes / 1024).toFixed(1)} KB · {b.recordCounts.batches} batches · {b.recordCounts.proposals} proposals · SHA256 {b.sha256.slice(0, 10)}
                    </div>
                  </div>
                  {currentUser?.role === 'ADMIN' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRestore(b.filename)}
                      className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
