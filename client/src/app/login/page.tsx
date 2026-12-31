'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { BrandLogo } from '@/components/brand-logo';
import { attachDirectionFillHandlers } from '@/components/motion-primitives';
import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/lib/api';

export default function Page() {
  return <Suspense><AuthForm /></Suspense>;
}

function AuthForm() {
  const params = useSearchParams();
  const next = params.get('next');
  const propertyId = params.get('propertyId');
  const suffix = propertyId && /^[a-f0-9-]{36}$/i.test(propertyId) ? 'propertyId=' + propertyId : '';
  const destination = next === 'chat' ? '/chat' + (suffix ? '?' + suffix : '')
    : next === 'saved' ? '/saved' : null;
  const query = destination ? '?next=' + next + (suffix ? '&' + suffix : '') : '';
  const router = useRouter();
  const { login } = useAuth();
  const fillHandlers = attachDirectionFillHandlers();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showTotp, setShowTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password, totpCode || undefined);
      router.push(destination ?? '/properties');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rw-auth">
      <div className="min-w-0">
        <BrandLogo />
        <h1 className="mt-4 text-3xl font-normal text-[var(--text-primary)]">Sign in</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Pick up your search with your saved homes and chats.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-[var(--text-secondary)]">
              Email address
            </label>
            <div className="rw-focus-line mt-1.5">
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-[var(--text-secondary)]">
              Password
            </label>
            <div className="rw-focus-line mt-1.5">
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowTotp((v) => !v)}
              className="text-xs font-semibold text-[var(--accent-teal-strong)] hover:underline cursor-pointer"
            >
              {showTotp ? 'Hide MFA code field' : 'Signing in as Administrator with MFA?'}
            </button>
            {showTotp && (
              <div className="mt-2">
                <label htmlFor="login-totp" className="block text-xs font-semibold">
                  6-digit Authenticator Code
                </label>
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm tabular-nums"
                />
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            {...fillHandlers}
            disabled={submitting}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[var(--accent-btn)] px-4 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[var(--text-secondary)]">
          New to RentWise AI?{' '}
          <Link href={'/register' + query} className="font-semibold text-[var(--accent-teal-strong)] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
