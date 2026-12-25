'use client';

import dynamic from 'next/dynamic';
import { motion, useScroll, useTransform } from 'framer-motion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ArrowRight, MapPin, MessageSquareText, Scale, Search } from 'lucide-react';
import {
  ARCHITECT_EASE,
  attachDirectionFillHandlers,
  CardSlideIn,
  MaskedHeadline,
  RevealBlock,
  ScrollHeading,
  SpinningStamp,
  ViewfinderBrackets,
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

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Canonical monthly totals',
    body: 'See base rent, service charge, utilities, deposit, and one-time move-in fees together in BDT.',
    href: '/properties',
    cta: 'Browse listings',
  },
  {
    step: '02',
    title: 'Side-by-side comparison',
    body: 'Rank 2 to 4 homes against your monthly cap, target size, neighborhood, and furnishing.',
    href: '/compare',
    cta: 'Open matrix',
  },
  {
    step: '03',
    title: 'Source-cited AI guidance',
    body: 'Ask natural questions and inspect the exact listing records and reviews behind every answer.',
    href: '/chat',
    cta: 'Ask advisor',
  },
];

export default function HomePage() {
  const router = useRouter();
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, 28]);
  const sceneScale = useTransform(scrollYProgress, [0, 1], [1, 0.975]);

  const [neighborhood, setNeighborhood] = useState('');
  const [budget, setBudget] = useState('');
  const [beds, setBeds] = useState('');

  const { data, isLoading } = useProperties({ limit: 6, status: 'AVAILABLE', sort: 'newest' });
  const fillHandlers = attachDirectionFillHandlers();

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
        className="rw-draft-grid border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.06fr_0.94fr] lg:py-20">
          <div className="space-y-6">
            <MaskedHeadline
              text="Rent with total cost clarity across Dhaka."
              className="text-4xl font-normal tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[62px] lg:leading-[1.03]"
            />

            <motion.p
              initial={{ opacity: 1, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.14, ease: ARCHITECT_EASE }}
              className="max-w-lg text-base leading-relaxed text-[var(--text-secondary)]"
            >
              Browse Dhaka apartments with real monthly and move-in costs upfront. Compare listings fairly and inspect the sources behind every recommendation.
            </motion.p>

            {/* Quick search */}
            <motion.form
              initial={{ opacity: 1, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.2, ease: ARCHITECT_EASE }}
              onSubmit={handleQuickSearch}
              className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 shadow-[var(--shadow-card)] sm:grid-cols-[1fr_1fr_0.85fr_auto]"
            >
              <div>
                <label
                  htmlFor="home-area"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Neighborhood
                </label>
                <div className="rw-focus-line mt-1.5">
                  <select
                    id="home-area"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
                  >
                    <option value="">Any area</option>
                    {DHAKA_NEIGHBORHOODS.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label
                  htmlFor="home-budget"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Max Monthly (BDT)
                </label>
                <div className="rw-focus-line mt-1.5">
                  <input
                    id="home-budget"
                    type="number"
                    min={0}
                    step={500}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="35000"
                    className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="home-beds"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Min Bedrooms
                </label>
                <div className="rw-focus-line mt-1.5">
                  <select
                    id="home-beds"
                    value={beds}
                    onChange={(e) => setBeds(e.target.value)}
                    className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
                  >
                    <option value="">Any</option>
                    <option value="0">Studio+</option>
                    <option value="1">1+</option>
                    <option value="2">2+</option>
                    <option value="3">3+</option>
                  </select>
                </div>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  {...fillHandlers}
                  className="rw-dir-fill inline-flex min-h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <Search className="h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
                  <span>Find Homes</span>
                </button>
              </div>
            </motion.form>
          </div>

          <motion.div
            style={{ y: sceneY, scale: sceneScale }}
            initial={{ opacity: 1, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.08, ease: ARCHITECT_EASE }}
            className="relative"
          >
            <div
              data-always="true"
              className="rw-viewfinder relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--brand-cream)] shadow-[var(--shadow-card)] dark:bg-[#111829]"
            >
              <ViewfinderBrackets color="var(--accent-teal-strong)" />
              <ResidenceScene />
            </div>
            <SpinningStamp
              label="DHAKA · COST LEDGER · BDT · RENTWISE · "
              sublabel="BDT"
              className="absolute -right-5 -top-7 hidden sm:block"
            />
          </motion.div>
        </div>
      </section>

      {/* Neighborhoods */}
      <section aria-labelledby="neighborhoods-heading" className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <ScrollHeading
            id="neighborhoods-heading"
            text="Neighborhoods"
            className="text-lg font-semibold text-[var(--text-primary)]"
          />
          <Link
            href="/properties"
            className="rw-built-underline gap-1.5 text-xs font-medium text-[var(--accent-teal-strong)]"
          >
            <span>View all</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {POPULAR_AREAS.map((area, index) => (
            <CardSlideIn key={area} index={index}>
              <Link
                href={`/properties?neighborhood=${encodeURIComponent(area)}`}
                {...fillHandlers}
                style={{ '--rw-fill-bg': 'var(--bg-teal-soft)' } as React.CSSProperties}
                className="rw-dir-fill flex min-h-12 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--brand-cerulean)]"
              >
                <MapPin className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
                <span>{area}</span>
              </Link>
            </CardSlideIn>
          ))}
        </div>
      </section>

      {/* Workflow proof strip */}
      <section aria-labelledby="workflow-heading" className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <ScrollHeading
          id="workflow-heading"
          text="How RentWise works"
          className="text-lg font-semibold text-[var(--text-primary)]"
        />
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {WORKFLOW_STEPS.map((item, idx) => (
            <CardSlideIn key={item.step} index={idx}>
              <div className="flex h-full flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
                <span className="font-mono text-xs font-medium tabular-nums text-[var(--accent-teal-strong)]">
                  {item.step}
                </span>
                <h3 className="mt-2.5 text-base font-semibold text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.body}
                </p>
                <Link
                  href={item.href}
                  className="rw-built-underline mt-4 w-fit gap-1.5 text-xs font-medium text-[var(--accent-teal-strong)]"
                >
                  <span>{item.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                </Link>
              </div>
            </CardSlideIn>
          ))}
        </div>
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
                  aria-hidden="true"
                  className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <div className="aspect-[3/2] bg-[var(--bg-muted)]" />
                  <div className="space-y-3 p-5">
                    <div className="h-3 w-28 rounded bg-[var(--bg-muted)]" />
                    <div className="h-5 w-44 rounded bg-[var(--bg-muted)]" />
                    <div className="h-16 rounded-lg bg-[var(--bg-muted)]" />
                    <div className="h-11 rounded-lg bg-[var(--bg-muted)]" />
                  </div>
                </div>
              ))
            : (data?.data ?? []).map((p, index) => (
                <CardSlideIn key={p.id} index={index}>
                  <PropertyCard property={p} />
                </CardSlideIn>
              ))}
        </div>
      </section>

      {/* Compact CTA */}
      <section className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <RevealBlock className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-[var(--brand-chartreuse)]/60 bg-[var(--accent-amber-bg)] p-7 sm:p-10">
            <div className="space-y-3">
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
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-muted)]"
              >
                <Scale className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
                <span>Compare</span>
              </Link>
              <Link
                href="/chat"
                {...fillHandlers}
                className="rw-dir-fill inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98]"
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
