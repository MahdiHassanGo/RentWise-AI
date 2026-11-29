'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  Database,
  MapPin,
  MessageSquareText,
  Scale,
  Search,
  Sparkles,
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
      <section className="relative border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-16">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-teal-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-teal-strong)]">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dhaka Residential Decision Platform · BDT</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl sm:leading-[1.12]">
              Rent with total cost clarity across Dhaka.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              Evaluate properties using verified monthly and move-in math, filter strictly on hard criteria, compare options side by side, and consult an evidence-grounded AI advisor.
            </p>

            {/* Quick search bar */}
            <form
              onSubmit={handleQuickSearch}
              className="grid gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 shadow-sm sm:grid-cols-[1fr_1fr_0.9fr_auto]"
            >
              <div>
                <label htmlFor="home-area" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Neighborhood
                </label>
                <select
                  id="home-area"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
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
                <label htmlFor="home-budget" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Max Monthly (BDT)
                </label>
                <input
                  id="home-budget"
                  type="number"
                  min={0}
                  step={500}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="e.g. 35000"
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="home-beds" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Min Bedrooms
                </label>
                <select
                  id="home-beds"
                  value={beds}
                  onChange={(e) => setBeds(e.target.value)}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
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
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#115E59] cursor-pointer"
                >
                  <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Find Homes</span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                Rent + Service + Utility Math
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                Zero Constraint Bypass in AI
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                Up to 4-Home Matrix Compare
              </span>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-md">
            <img
              src="/images/properties/hero-residence.jpg"
              alt="Contemporary residential architecture with glass balconies and sunlit facade"
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#0F172A]/85 px-4 py-3 text-white backdrop-blur-sm">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5EEAD4]">
                  Dhaka Verified Catalog
                </p>
                <p className="text-sm font-bold">Full Monthly & Upfront BDT Breakdown</p>
              </div>
              <span className="rounded-full bg-[#0F766E] px-3 py-1 text-xs font-semibold">
                12 Neighborhoods
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Neighborhood quick filter bar */}
      <section aria-labelledby="neighborhoods-heading" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="neighborhoods-heading" className="text-lg font-bold text-[var(--text-primary)]">
            Browse by Dhaka Neighborhood
          </h2>
          <Link
            href="/properties"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-teal-strong)] hover:underline"
          >
            <span>All 12 neighborhoods</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {POPULAR_AREAS.map((area) => (
            <Link
              key={area}
              href={`/properties?neighborhood=${encodeURIComponent(area)}`}
              className="flex min-h-12 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)] shadow-sm transition-all hover:border-[#0F766E] hover:bg-[var(--bg-teal-soft)]"
            >
              <MapPin className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" aria-hidden="true" />
              <span>{area}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured listings */}
      <section aria-labelledby="featured-heading" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="featured-heading" className="text-2xl font-bold text-[var(--text-primary)]">
              Featured Residences
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Transparent monthly cost totals including rent, service charge, and estimated utilities.
            </p>
          </div>
          <Link
            href="/properties"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
          >
            <span>Explore full catalog</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? [1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-96 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]"
                />
              ))
            : (data?.data ?? []).map((p) => <PropertyCard key={p.id} property={p} />)}
        </div>
      </section>

      {/* Architecture & decision workflow */}
      <section aria-labelledby="pillars-heading" className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 id="pillars-heading" className="text-2xl font-bold text-[var(--text-primary)]">
              Built for Confident Rental Decisions
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Every number is computed deterministically server-side, and every AI recommendation cites canonical listing evidence.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
                <Calculator className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-[var(--text-primary)]">
                Exact Monthly & Upfront Totals
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                See base rent plus building service charges, utility estimates, security deposit, and one-time move-in costs with missing fields clearly surfaced.
              </p>
            </article>

            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
                <Database className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-[var(--text-primary)]">
                Constraint-Gated Search
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Hard filters for budget ceiling, neighborhood, bedroom floor, and required accessibility or utility amenities run in SQL prior to semantic ranking.
              </p>
            </article>

            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
                <MessageSquareText className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-[var(--text-primary)]">
                Evidence-Verified AI Advisory
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Responses cite specific listing records ([P#]), resident feedback ([R#]), or lease guidance ([W#]) verified by deterministic checks.
              </p>
            </article>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-teal-soft)] p-6 sm:p-8">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Ready to shortlist your next Dhaka apartment?
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">
                Compare up to 4 residences side by side or start a tailored search with the AI Advisor.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/compare"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                <Scale className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                <span>Compare Tool</span>
              </Link>
              <Link
                href="/chat"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#115E59]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Launch AI Advisor</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
