'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { apiFetch } from '@/lib/api';

export default function AccountPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [verifyToken, setVerifyToken] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (loading) {
    return <div className="mx-auto max-w-2xl px-4 py-12 text-sm text-[var(--text-secondary)]">Loading account...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
          <h1 className="font-display text-3xl font-normal text-[var(--text-primary)]">Account & Privacy</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Sign in to manage email verification, saved conversations, or permanent account deletion.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white hover:bg-[var(--accent-btn-hover)]"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiFetch('/auth/verify-email', {
        method: 'POST',
        body: { token: verifyToken.trim() },
      });
      await refreshUser();
      setVerifyToken('');
      setStatusMsg('Email verified successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiFetch('/account', {
        method: 'DELETE',
        body: { password: deletePassword },
      });
      await refreshUser();
      router.push('/');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete account');
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-8 sm:px-6">
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <h1 className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">Account & Privacy</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Signed in as {user.displayName} ({user.email}) · Role: {user.role}
        </p>
      </div>

      {statusMsg && (
        <p role="status" className="rounded-xl bg-[var(--bg-teal-soft)] p-3.5 text-xs font-semibold text-[var(--accent-teal-strong)]">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="rounded-xl bg-red-50 p-3.5 text-xs font-semibold text-red-900 dark:bg-red-950/40 dark:text-red-200">
          {errorMsg}
        </p>
      )}

      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
        <h2 className="text-base font-bold text-[var(--text-primary)]">Email Verification Status</h2>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {user.emailVerified
            ? 'Your email address is verified. You can submit property reviews for moderation.'
            : 'Email not yet verified. Enter your verification token from your confirmation dispatch.'}
        </p>
        {!user.emailVerified && (
          <form onSubmit={handleVerify} className="flex flex-wrap gap-2.5 pt-1">
            <label htmlFor="verify-token" className="sr-only">
              Verification token
            </label>
            <div className="rw-focus-line flex-1">
              <input
                id="verify-token"
                type="text"
                required
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                placeholder="Paste verification token"
                className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white hover:bg-[var(--accent-btn-hover)] cursor-pointer"
            >
              Verify Email
            </button>
          </form>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-red-300 bg-[var(--bg-surface)] p-6 shadow-sm dark:border-red-900">
        <h2 className="text-base font-bold text-[var(--danger)]">Delete Account & Data</h2>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          Permanently erases your profile, active sessions, saved residences, and chat history. Re-enter your password to confirm.
        </p>
        <form onSubmit={handleDeleteAccount} className="flex flex-wrap gap-2.5 pt-1">
          <label htmlFor="delete-pwd" className="sr-only">
            Confirm password to delete account
          </label>
            <div className="rw-focus-line flex-1">
              <input
                id="delete-pwd"
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Current password"
                className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </div>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-lg bg-[var(--danger-solid)] px-5 text-sm font-medium text-white hover:bg-[var(--danger-solid-hover)] cursor-pointer"
          >
            Delete Account
          </button>
        </form>
      </section>
    </div>
  );
}
