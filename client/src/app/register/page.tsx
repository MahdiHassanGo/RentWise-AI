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
  const { register } = useAuth();
  const fillHandlers = attachDirectionFillHandlers();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(email, password, displayName);
      router.push(destination ?? '/account');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Registration failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rw-auth">
      <div className="min-w-0">
        <BrandLogo />
        <h1 className="mt-4 text-3xl font-normal text-[var(--text-primary)]">Create account</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Save homes and keep your conversations with the AI Advisor.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-[var(--text-secondary)]">
              Display name
            </label>
            <div className="rw-focus-line mt-1.5">
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--text-secondary)]">
              Email address
            </label>
            <div className="rw-focus-line mt-1.5">
              <input
                id="reg-email"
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
            <label htmlFor="reg-password" className="block text-xs font-medium text-[var(--text-secondary)]">
              Password (minimum 12 characters)
            </label>
            <div className="rw-focus-line mt-1.5">
              <input
                id="reg-password"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </div>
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
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[var(--text-secondary)]">
          Already have an account?{' '}
          <Link href={'/login' + query} className="font-semibold text-[var(--accent-teal-strong)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
