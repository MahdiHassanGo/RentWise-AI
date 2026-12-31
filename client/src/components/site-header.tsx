'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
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
import { BrandLogo } from './brand-logo';
import {
  ARCHITECT_EASE,
  attachDirectionFillHandlers,
  ScrollProgressRule,
  SwellingRingDot,
} from './motion-primitives';
import { ThemeToggle } from './theme-toggle';

export function SiteHeader() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { ids } = useCompareIds();
  const [mobileOpen, setMobileOpen] = useState(false);
  const fillHandlers = attachDirectionFillHandlers();

  const navItems = [
    { href: '/properties', label: 'Explore', icon: Compass },
    { href: '/compare', label: `Compare${ids.length > 0 ? ` (${ids.length})` : ''}`, icon: Scale },
    { href: '/chat', label: 'AI Advisor', icon: MessageSquareText },
    { href: '/saved', label: 'Saved', icon: Heart },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur supports-[backdrop-filter]:bg-[var(--bg-surface)]/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <BrandLogo />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative isolate inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition-colors duration-150 ${
                  active
                    ? 'font-medium text-[var(--accent-teal-strong)]'
                    : 'font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ duration: 0.24, ease: ARCHITECT_EASE }}
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 rounded-lg border border-[var(--brand-cerulean)]/25 bg-[var(--bg-teal-soft)]"
                  />
                )}
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
                <span className="rw-built-underline" data-active={active ? 'true' : undefined}>
                  {item.label}
                </span>
                {item.href === '/compare' && ids.length > 0 && (
                  <SwellingRingDot burstKey={ids.length} className="text-[var(--accent-teal-strong)]" />
                )}
              </Link>
            );
          })}
          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className={`relative isolate inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition-colors duration-150 ${
                pathname.startsWith('/admin')
                  ? 'font-medium text-[var(--accent-teal-strong)]'
                  : 'font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {pathname.startsWith('/admin') && (
                <motion.span
                  layoutId="nav-active-pill"
                  transition={{ duration: 0.24, ease: ARCHITECT_EASE }}
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-lg bg-[var(--bg-teal-soft)]"
                />
              )}
              <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
              <span>Admin</span>
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <div className="hidden items-center gap-2 lg:flex">
              <Link
                href="/account"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--text-primary)] transition-[background-color] duration-150 hover:bg-[var(--bg-muted)]"
              >
                <User className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
                <span className="max-w-28 truncate">{user.displayName}</span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-subtle)] px-3.5 text-sm font-medium text-[var(--text-secondary)] transition-[background-color] duration-150 hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 lg:flex">
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium text-[var(--text-secondary)] transition-[background-color] duration-150 hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                {...fillHandlers}
                className="rw-dir-fill inline-flex min-h-10 items-center rounded-lg bg-[var(--accent-btn)] px-4 text-sm font-medium text-white shadow-sm transition-transform duration-150 active:scale-[0.98]"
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
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] lg:hidden cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" strokeWidth={1.65} aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={1.65} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: ARCHITECT_EASE }}
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 lg:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-11 items-center gap-3 rounded-lg px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                  >
                    <Icon className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {user?.role === 'ADMIN' && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-11 items-center gap-3 rounded-lg px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                >
                  <ShieldCheck className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
                  <span>Admin Console</span>
                </Link>
              )}
              <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3">
                {user ? (
                  <>
                    <Link
                      href="/account"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] px-4 text-sm font-medium"
                    >
                      Account ({user.displayName})
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        void logout();
                      }}
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] px-4 text-sm font-medium text-[var(--text-secondary)] cursor-pointer"
                    >
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] px-4 text-sm font-medium"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent-btn)] px-4 text-sm font-medium text-white"
                    >
                      Get started
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
      <ScrollProgressRule />
    </header>
  );
}
