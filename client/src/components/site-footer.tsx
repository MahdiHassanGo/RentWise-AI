import Link from 'next/link';
import { BrandLogo } from './brand-logo';

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div className="max-w-sm">
            <Link href="/" className="inline-flex items-center">
              <BrandLogo compact />
            </Link>
            <p className="mt-2.5 text-sm text-[var(--text-secondary)]">
              Dhaka apartments with clear monthly and move-in costs.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-8 gap-y-2 text-sm text-[var(--text-secondary)]">
            <Link href="/properties" className="hover:text-[var(--accent-teal-strong)]">
              Explore
            </Link>
            <Link href="/compare" className="hover:text-[var(--accent-teal-strong)]">
              Compare
            </Link>
            <Link href="/chat" className="hover:text-[var(--accent-teal-strong)]">
              AI Advisor
            </Link>
            <Link href="/saved" className="hover:text-[var(--accent-teal-strong)]">
              Saved
            </Link>
          </nav>
        </div>

        <div className="mt-8 border-t border-[var(--border-subtle)] pt-5 text-xs text-[var(--text-muted)]">
          <p>© {new Date().getFullYear()} RentWise AI · Dhaka</p>
        </div>
      </div>
    </footer>
  );
}
