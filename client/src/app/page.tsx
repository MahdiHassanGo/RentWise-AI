'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  Database,
  MapPin,
  MessageSquareText,
  Scale,
  Search,
} from 'lucide-react';
import { PropertyCard } from '@/components/property-card';
import { useProperties } from '@/hooks/useProperties';
import { DHAKA_NEIGHBORHOODS } from '@/lib/formatting';

const POPULAR_AREAS = ['Dhanmondi', 'Gulshan', 'Banani', 'Uttara', 'Bashundhara', 'Mirpur'];

export default function HomePage() {
  const router = useRouter();
  const [neighborhood, setNeighborhood] = useState('');
  const [budget, setBudget] = useState('');
  const [beds, setBeds] = useState('');

  const { data, isLoading } = useProperties({ limit: 6, status: 'AVAILABLE', sort: 'newest' });

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const sp = new URLSearchParams();
    if (neighborhood) sp.set('neighborhood', neighborhood);
    if (budget) sp.set('maxTotalMonthlyCost', budget);
    if (beds) sp.set('minBedrooms', beds);
    router.push(`/properties?${sp.toString()}`);
  };

  return (
    <div>
      {/* Hero section */}
      <section className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:py-16">
          <div className="rw-enter space-y-6">
            <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--text-muted)]">
              <span
                className="inline-block h-2 w-2 rounded-full bg-[var(--brand-sage)]"
                aria-hidden="true"
              />
              <span className="font-mono">Dhaka Residential Ledger · BDT</span>
            </div>

            <h1 className="text-4xl font-normal tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[56px] lg:leading-[1.06]">
              Rent with total cost clarity across Dhaka.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              Evaluate properties using verified monthly and move-in math, filter strictly on hard criteria, compare options side by side, and consult an evidence-grounded AI advisor.
            </p>

            {/* Quick search bar */}
            <form
              onSubmit={handleQuickSearch}
              className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-[1fr_1fr_0.85fr_auto]"
            >
              <div>
                <label
                  htmlFor="home-area"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Neighborhood
                </label>
                <select
                  id="home-area"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="mt-1.5 w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="">Any area</option>
                  {DHAKA_NEIGHBORHOODS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="home-budget"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Max Monthly (BDT)
                </label>
                <input
                  id="home-budget"
                  type="number"
                  min={0}
                  step={500}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="35000"
                  className="mt-1.5 w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label
                  htmlFor="home-beds"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Min Bedrooms
                </label>
                <select
                  id="home-beds"
                  value={beds}
                  onChange={(e) => setBeds(e.target.value)}
                  className="mt-1.5 w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="">Any</option>
                  <option value="0">Studio+</option>
                  <option value="1">1+</option>
                  <option value="2">2+</option>
                  <option value="3">3+</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[var(--accent-btn-hover)] active:scale-[0.985] cursor-pointer"
                >
                  <Search className="h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
                  <span>Find Homes</span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--accent-teal-strong)]" strokeWidth={2} aria-hidden="true" />
                Rent + service + utility math
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--accent-teal-strong)]" strokeWidth={2} aria-hidden="true" />
                Zero constraint bypass in AI
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--accent-teal-strong)]" strokeWidth={2} aria-hidden="true" />
                4-home matrix compare
              </span>
            </div>
          </div>

          <div className="rw-enter rw-stagger-2 relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]">
            <img
              src="/images/properties/hero-residence.jpg"
              alt="Dhaka red-brick apartment facade with planted balconies in warm afternoon light"
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
              <div>
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  Dhaka verified catalog
                </p>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Full monthly & upfront BDT breakdown
                </p>
              </div>
              <span className="rounded-md bg-[#FFF2A0] px-2.5 py-1 font-mono text-xs font-medium text-[#2B240F]">
                12 neighborhoods
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Neighborhood quick filter bar */}
      <section aria-labelledby="neighborhoods-heading" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="neighborhoods-heading" className="text-lg font-semibold text-[var(--text-primary)]">
            Browse by Dhaka neighborhood
          </h2>
          <Link
            href="/properties"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-teal-strong)] hover:underline"
          >
            <span>All 12 neighborhoods</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {POPULAR_AREAS.map((area) => (
            <Link
              key={area}
              href={`/properties?neighborhood=${encodeURIComponent(area)}`}
              className="flex min-h-12 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-medium text-[var(--text-primary)] transition-[border-color,background-color] duration-150 hover:border-[var(--brand-sage)] hover:bg-[var(--bg-teal-soft)]"
            >
              <MapPin className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
              <span>{area}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured listings */}
      <section aria-labelledby="featured-heading" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="featured-heading" className="text-2xl font-semibold text-[var(--text-primary)]">
              Featured residences
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Transparent monthly totals combining rent, service charge, and estimated utilities.
            </p>
          </div>
          <Link
            href="/properties"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-muted)]"
          >
            <span>Explore full catalog</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? [1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-96 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]"
                />
              ))
            : (data?.data ?? []).map((p) => (
                <PropertyCard key={p.id} property={p} />
              ))}
        </div>
      </section>

      {/* Architecture & decision workflow */}
      <section
        aria-labelledby="pillars-heading"
        className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 id="pillars-heading" className="text-2xl font-semibold text-[var(--text-primary)]">
              Built for clear rental decisions
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Every figure is calculated deterministically on the server, and every AI response cites verified listing evidence.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
                <Calculator className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                Exact monthly & upfront totals
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                See base rent plus building service charges, utility estimates, security deposit, and one-time move-in costs with missing fields clearly surfaced.
              </p>
            </article>

            <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
                <Database className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                Constraint-gated search
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Hard filters for budget ceiling, neighborhood, bedroom floor, and required utilities run in Postgres prior to semantic ranking.
              </p>
            </article>

            <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
                <MessageSquareText className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                Evidence-verified advisory
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Responses cite specific listing records ([P#]), resident feedback ([R#]), or lease guidance ([W#]) verified by deterministic checks.
              </p>
            </article>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-teal-soft)] p-6 sm:p-8">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                Ready to shortlist your next Dhaka apartment?
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">
                Compare up to 4 residences side by side or start a tailored search with the AI Advisor.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/compare"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-muted)]"
              >
                <Scale className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
                <span>Compare Tool</span>
              </Link>
              <Link
                href="/chat"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[var(--accent-btn-hover)] active:scale-[0.985]"
              >
                <MessageSquareText className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                <span>Launch AI Advisor</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
