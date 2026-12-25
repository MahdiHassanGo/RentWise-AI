import Link from 'next/link';
import { BrandLogo } from './brand-logo';

const FOOTER_LINKS = [
  { href: '/properties', label: 'Explore' },
  { href: '/compare', label: 'Compare' },
  { href: '/chat', label: 'AI Advisor' },
  { href: '/saved', label: 'Saved' },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div className="max-w-sm">
            <Link href="/" className="inline-flex items-center">
              <BrandLogo compact />
            </Link>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Dhaka apartments with clear monthly and move-in costs, side-by-side scoring, and source-cited guidance.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-[var(--text-secondary)]"
          >
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rw-built-underline hover:text-[var(--accent-teal-strong)]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-5 text-xs text-[var(--text-muted)]">
          <p>© {new Date().getFullYear()} RentWise AI · Dhaka</p>
          <p className="font-mono text-[11px]">Currency: BDT · Canonical cost ledger</p>
        </div>
      </div>
    </footer>
  );
}
