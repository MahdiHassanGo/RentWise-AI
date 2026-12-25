'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { LayoutGrid, Map as MapIcon, SlidersHorizontal, X } from 'lucide-react';
import { ARCHITECT_EASE, CardSlideIn, SwellingRingDot } from '@/components/motion-primitives';
import { PropertyCard } from '@/components/property-card';
import { PropertyFilters } from '@/components/property-filters';
import { useProperties, type PropertyQueryFilters } from '@/hooks/useProperties';
import { useCompareIds } from '@/lib/compare-store';
import { DHAKA_NEIGHBORHOODS } from '@/lib/formatting';

function ExploreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showSchematic, setShowSchematic] = useState(false);
  const { ids: compareIds, clear: clearCompare } = useCompareIds();

  const filters: PropertyQueryFilters = useMemo(
    () => ({
      q: searchParams.get('q') ?? undefined,
      neighborhood: searchParams.get('neighborhood') ?? undefined,
      propertyType: searchParams.get('propertyType') ?? undefined,
      furnishing: searchParams.get('furnishing') ?? undefined,
      minBedrooms: searchParams.get('minBedrooms')
        ? Number(searchParams.get('minBedrooms'))
        : undefined,
      minBathrooms: searchParams.get('minBathrooms')
        ? Number(searchParams.get('minBathrooms'))
        : undefined,
      maxTotalMonthlyCost: searchParams.get('maxTotalMonthlyCost')
        ? Number(searchParams.get('maxTotalMonthlyCost'))
        : undefined,
      maxMonthlyRent: searchParams.get('maxMonthlyRent')
        ? Number(searchParams.get('maxMonthlyRent'))
        : undefined,
      petsAllowed: searchParams.get('petsAllowed') === 'true' ? true : undefined,
      amenities: searchParams.get('amenities')
        ? searchParams.get('amenities')!.split(',').filter(Boolean)
        : [],
      status: (searchParams.get('status') as 'AVAILABLE' | 'UNAVAILABLE' | 'ALL') ?? 'AVAILABLE',
      sort: searchParams.get('sort') ?? 'newest',
      page: searchParams.get('page') ? Number(searchParams.get('page')) : 1,
      limit: 12,
    }),
    [searchParams],
  );

  const updateUrlFilters = (next: PropertyQueryFilters) => {
    const sp = new URLSearchParams();
    if (next.q) sp.set('q', next.q);
    if (next.neighborhood) sp.set('neighborhood', next.neighborhood);
    if (next.propertyType) sp.set('propertyType', next.propertyType);
    if (next.furnishing) sp.set('furnishing', next.furnishing);
    if (next.minBedrooms !== undefined) sp.set('minBedrooms', String(next.minBedrooms));
    if (next.minBathrooms !== undefined) sp.set('minBathrooms', String(next.minBathrooms));
    if (next.maxTotalMonthlyCost !== undefined) {
      sp.set('maxTotalMonthlyCost', String(next.maxTotalMonthlyCost));
    }
    if (next.maxMonthlyRent !== undefined) sp.set('maxMonthlyRent', String(next.maxMonthlyRent));
    if (next.petsAllowed) sp.set('petsAllowed', 'true');
    if (next.amenities && next.amenities.length > 0) {
      sp.set('amenities', next.amenities.join(','));
    }
    if (next.status && next.status !== 'AVAILABLE') sp.set('status', next.status);
    if (next.sort && next.sort !== 'newest') sp.set('sort', next.sort);
    if (next.page && next.page > 1) sp.set('page', String(next.page));
    router.replace(`/properties?${sp.toString()}`, { scroll: false });
  };

  const { data, isLoading, isError, error } = useProperties(filters);
  const items = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <h1 className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
            Explore Dhaka Residences
          </h1>
          <p className="mt-1 text-sm tabular-nums text-[var(--text-secondary)]">
            {meta ? `${meta.total} homes available to inspect` : 'Loading catalog...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium lg:hidden cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Filters</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSchematic((v) => !v)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            {showSchematic ? (
              <LayoutGrid className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
            ) : (
              <MapIcon className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
            )}
            <span>{showSchematic ? 'Hide Area Index' : 'Area Quick Index'}</span>
          </button>

          <div>
            <label htmlFor="sort-select" className="sr-only">
              Sort listings
            </label>
            <select
              id="sort-select"
              value={filters.sort ?? 'newest'}
              onChange={(e) => updateUrlFilters({ ...filters, sort: e.target.value, page: 1 })}
              className="min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium"
            >
              <option value="newest">Newest updated</option>
              <option value="total_cost_asc">Est. monthly cost: Low to High</option>
              <option value="total_cost_desc">Est. monthly cost: High to Low</option>
              <option value="rent_asc">Base rent: Low to High</option>
              <option value="rent_desc">Base rent: High to Low</option>
              <option value="rating_desc">Highest approved rating</option>
            </select>
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {showSchematic && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: ARCHITECT_EASE }}
            className="mt-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm"
          >
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Illustrative Area Directory — Select a Dhaka zone to scope search results
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
              {DHAKA_NEIGHBORHOODS.map((area) => {
                const selected = filters.neighborhood === area;
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() =>
                      updateUrlFilters({
                        ...filters,
                        neighborhood: selected ? undefined : area,
                        page: 1,
                      })
                    }
                    className={`min-h-11 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                      selected
                        ? 'border-[var(--accent-teal-strong)] bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    {area}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {compareIds.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--brand-cerulean)] bg-[var(--bg-teal-soft)] px-5 py-3.5 text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <SwellingRingDot burstKey={compareIds.length} className="text-[var(--accent-teal-strong)]" />
            <span className="tabular-nums">
              {compareIds.length} of 4 residences selected for side-by-side comparison
            </span>
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={clearCompare}
              className="text-xs font-medium text-[var(--text-secondary)] hover:underline cursor-pointer"
            >
              Clear selection
            </button>
            <Link
              href={`/compare?ids=${compareIds.join(',')}`}
              className={`inline-flex min-h-10 items-center rounded-lg px-4 text-xs font-medium text-white transition-colors duration-150 ${
                compareIds.length >= 2
                  ? 'bg-[var(--accent-btn)] hover:bg-[var(--accent-btn-hover)]'
                  : 'pointer-events-none bg-[var(--text-muted)]'
              }`}
            >
              {compareIds.length >= 2 ? 'Open Comparison' : 'Select at least 2'}
            </Link>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[288px_1fr]">
        <aside
          aria-label="Property filters"
          className="hidden h-fit rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm lg:sticky lg:top-28 lg:block"
        >
          <PropertyFilters
            filters={filters}
            onChange={updateUrlFilters}
            onReset={() => router.replace('/properties')}
          />
        </aside>

        <div>
          {isLoading ? (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <div className="aspect-[3/2] bg-[var(--bg-muted)]" />
                  <div className="space-y-3 p-5">
                    <div className="h-3 w-24 rounded bg-[var(--bg-muted)]" />
                    <div className="h-5 w-40 rounded bg-[var(--bg-muted)]" />
                    <div className="h-16 rounded-lg bg-[var(--bg-muted)]" />
                    <div className="h-11 rounded-lg bg-[var(--bg-muted)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            >
              {error instanceof Error ? error.message : 'Unable to load properties'}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center shadow-sm">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                No listings match these exact constraints
              </h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Increase your monthly budget cap, adjust required amenities, or reset active filters to view available residences.
              </p>
              <button
                type="button"
                onClick={() => router.replace('/properties')}
                className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-btn-hover)] cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((property, index) => (
                  <CardSlideIn key={property.id} index={index}>
                    <PropertyCard property={property} />
                  </CardSlideIn>
                ))}
              </div>

              {meta && meta.totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-10 flex items-center justify-center gap-3"
                >
                  <button
                    type="button"
                    disabled={meta.page <= 1}
                    onClick={() => updateUrlFilters({ ...filters, page: meta.page - 1 })}
                    className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="text-sm font-medium tabular-nums text-[var(--text-secondary)]">
                    Page {meta.page} of {meta.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={meta.page >= meta.totalPages}
                    onClick={() => updateUrlFilters({ ...filters, page: meta.page + 1 })}
                    className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label="Filter properties"
            className="fixed inset-0 z-50 flex bg-black/55 lg:hidden"
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: ARCHITECT_EASE }}
              className="ml-auto h-full w-full max-w-sm overflow-y-auto bg-[var(--bg-surface)] p-5 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-base font-bold">Refine Search</span>
                <button
                  type="button"
                  aria-label="Close filters"
                  onClick={() => setDrawerOpen(false)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <PropertyFilters
                filters={filters}
                onChange={updateUrlFilters}
                onReset={() => {
                  router.replace('/properties');
                  setDrawerOpen(false);
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function ExplorePropertiesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-secondary)]">
          Loading residential catalog...
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}
