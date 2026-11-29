'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  Compass,
  Heart,
  Menu,
  MessageSquareText,
  Scale,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useCompareIds } from '@/lib/compare-store';
import { ThemeToggle } from './theme-toggle';

export function SiteHeader() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { ids } = useCompareIds();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: '/properties', label: 'Explore', icon: Compass },
    { href: '/compare', label: `Compare${ids.length > 0 ? ` (${ids.length})` : ''}`, icon: Scale },
    { href: '/chat', label: 'AI Advisor', icon: MessageSquareText },
    { href: '/saved', label: 'Saved', icon: Heart },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur supports-[backdrop-filter]:bg-[var(--bg-surface)]/85">
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-1.5 text-center text-xs text-[var(--text-secondary)]">
        Property information is provided for illustrative purposes. Confirm pricing, availability and rental conditions directly with the property provider.
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--text-primary)]"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span>RentWise AI</span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-teal-strong)]">
              Dhaka Residences
            </span>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium ${
                  active
                    ? 'bg-[var(--bg-teal-soft)] font-semibold text-[var(--accent-teal-strong)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium ${
                pathname.startsWith('/admin')
                  ? 'bg-[var(--bg-teal-soft)] font-semibold text-[var(--accent-teal-strong)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Admin</span>
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <div className="hidden items-center gap-2 md:flex">
              <Link
                href="/account"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                <User className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                <span>{user.displayName}</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] px-3.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-11 items-center rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#115E59]"
              >
                Get started
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] md:hidden cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                >
                  <Icon className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            {user?.role === 'ADMIN' && (
              <Link
                href="/admin"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                <ShieldCheck className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                <span>Admin Console</span>
              </Link>
            )}
            <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3">
              {user ? (
                <>
                  <Link
                    href="/account"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium"
                  >
                    Account ({user.displayName})
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      void logout();
                    }}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium text-[var(--text-secondary)] cursor-pointer"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white"
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
