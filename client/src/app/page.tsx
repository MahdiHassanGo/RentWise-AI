'use client';

import dynamic from 'next/dynamic';
import { motion, useScroll, useTransform } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ArrowRight, MapPin, MessageSquareText, Scale, Search } from 'lucide-react';
import {
  ARCHITECT_EASE,
  MaskedHeadline,
  RevealBlock,
  ScrollHeading,
} from '@/components/motion-primitives';
import { PropertyCard } from '@/components/property-card';
import { useProperties } from '@/hooks/useProperties';
import { DHAKA_NEIGHBORHOODS } from '@/lib/formatting';

const ResidenceScene = dynamic(
  () => import('@/components/residence-scene').then((m) => m.ResidenceScene),
  {
    ssr: false,
    loading: () => (
      <img
        src="/images/properties/hero-residence.jpg"
        alt="Dhaka apartment facade with planted balconies in daylight"
        className="aspect-[4/3] w-full object-cover"
      />
    ),
  },
);

const POPULAR_AREAS = ['Dhanmondi', 'Gulshan', 'Banani', 'Uttara', 'Bashundhara', 'Mirpur'];

export default function HomePage() {
  const router = useRouter();
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, 32]);
  const sceneScale = useTransform(scrollYProgress, [0, 1], [1, 0.97]);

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
      {/* Hero */}
      <section
        ref={heroRef}
        className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.06fr_0.94fr] lg:py-20">
          <div className="space-y-6">
            <MaskedHeadline
              text="Rent with total cost clarity across Dhaka."
              className="text-4xl font-normal tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[62px] lg:leading-[1.04]"
            />

            <motion.p
              initial={{ opacity: 1, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.14, ease: ARCHITECT_EASE }}
              className="max-w-md text-base leading-relaxed text-[var(--text-secondary)]"
            >
              Browse Dhaka apartments with real monthly and move-in costs upfront.
            </motion.p>

            {/* Quick search */}
            <motion.form
              initial={{ opacity: 1, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.2, ease: ARCHITECT_EASE }}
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
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-btn-hover)] cursor-pointer"
                >
                  <Search className="h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
                  <span>Find Homes</span>
                </motion.button>
              </div>
            </motion.form>
          </div>

          <motion.div
            style={{ y: sceneY, scale: sceneScale }}
            initial={{ opacity: 1, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.08, ease: ARCHITECT_EASE }}
            className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--brand-cream)] dark:bg-[#111829]"
          >
            <ResidenceScene />
          </motion.div>
        </div>
      </section>

      {/* Neighborhoods */}
      <section aria-labelledby="neighborhoods-heading" className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <ScrollHeading
            id="neighborhoods-heading"
            text="Neighborhoods"
            className="text-lg font-semibold text-[var(--text-primary)]"
          />
          <Link
            href="/properties"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-teal-strong)] hover:underline"
          >
            <span>View all</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
          </Link>
        </div>
        <RevealBlock className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {POPULAR_AREAS.map((area) => (
            <Link
              key={area}
              href={`/properties?neighborhood=${encodeURIComponent(area)}`}
              className="flex min-h-12 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-medium text-[var(--text-primary)] transition-[border-color,background-color] duration-150 hover:border-[var(--brand-cerulean)] hover:bg-[var(--bg-teal-soft)]"
            >
              <MapPin className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
              <span>{area}</span>
            </Link>
          ))}
        </RevealBlock>
      </section>

      {/* Featured listings */}
      <section aria-labelledby="featured-heading" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <ScrollHeading
            id="featured-heading"
            text="Featured residences"
            className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl"
          />
          <Link
            href="/properties"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-muted)]"
          >
            <span>Explore all</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? [1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-96 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]"
                />
              ))
            : (data?.data ?? []).map((p) => <PropertyCard key={p.id} property={p} />)}
        </div>
      </section>

      {/* Compact CTA */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <RevealBlock className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-amber-bg)] p-7 sm:p-10">
            <div className="space-y-1.5">
              <ScrollHeading
                text="Shortlist your next home."
                className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl"
              />
              <p className="text-sm text-[var(--text-secondary)]">
                Compare listings side by side or ask the advisor.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/compare"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-muted)]"
              >
                <Scale className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
                <span>Compare</span>
              </Link>
              <Link
                href="/chat"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[var(--accent-btn-hover)] active:scale-[0.985]"
              >
                <MessageSquareText className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                <span>AI Advisor</span>
              </Link>
            </div>
          </RevealBlock>
        </div>
      </section>
    </div>
  );
}
