import Link from 'next/link';
import { Building2, ShieldCheck } from 'lucide-react';

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-base font-bold text-[var(--text-primary)]"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E] text-white">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>RentWise AI</span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Dhaka residential decision-support combining transparent total monthly cost math, objective multi-home comparison, and evidence-cited AI advisory.
            </p>
            <div className="mt-4 inline-flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]"
                aria-hidden="true"
              />
              <span>
                Property information is provided for illustrative purposes. Confirm pricing, availability and rental conditions directly with the property provider.
              </span>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">
              Platform
            </h2>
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
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">
              Transparency
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>BDT minor-unit deterministic billing</li>
              <li>Constraint-first SQL + vector search</li>
              <li>Source-verified numeric citations</li>
              <li>Protected-trait & PII screening guardrails</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-secondary)]">
          <p>© {new Date().getFullYear()} RentWise AI Platform · Greater Dhaka</p>
          <p>WCAG 2.2 AA · CSP Nonce Protected · Canonical Evidence Pipeline</p>
        </div>
      </div>
    </footer>
  );
}
