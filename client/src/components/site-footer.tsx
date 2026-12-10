import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { BrandLogo } from './brand-logo';

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Link href="/" className="inline-flex items-center">
              <BrandLogo />
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Dhaka residential decision-support combining transparent total monthly cost math, objective multi-home comparison, and evidence-cited AI advisory.
            </p>
            <div className="mt-4 inline-flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]"
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <span>
                Property information is provided for illustrative purposes. Confirm pricing, availability and rental conditions directly with the property provider.
              </span>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Platform</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <Link href="/properties" className="hover:text-[var(--accent-teal-strong)]">
                  Explore Listings
                </Link>
              </li>
              <li>
                <Link href="/compare" className="hover:text-[var(--accent-teal-strong)]">
                  Compare Side by Side
                </Link>
              </li>
              <li>
                <Link href="/chat" className="hover:text-[var(--accent-teal-strong)]">
                  AI Rental Advisor
                </Link>
              </li>
              <li>
                <Link href="/saved" className="hover:text-[var(--accent-teal-strong)]">
                  Saved Residences
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Transparency</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>BDT minor-unit deterministic billing</li>
              <li>Constraint-first SQL + vector search</li>
              <li>Source-verified numeric citations</li>
              <li>Protected-trait & PII screening guardrails</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-6 font-mono text-xs text-[var(--text-muted)]">
          <p>© {new Date().getFullYear()} RentWise AI · Greater Dhaka</p>
          <p>WCAG 2.2 AA · CSP Nonce · Canonical Evidence Pipeline</p>
        </div>
      </div>
    </footer>
  );
}
