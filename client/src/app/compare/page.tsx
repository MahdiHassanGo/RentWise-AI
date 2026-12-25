'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { ComparisonTable } from '@/components/comparison-table';
import { useCompareProperties } from '@/hooks/useProperties';
import { useCompareIds } from '@/lib/compare-store';
import { DHAKA_NEIGHBORHOODS } from '@/lib/formatting';

function CompareContent() {
  const searchParams = useSearchParams();
  const { ids: storedIds, toggle } = useCompareIds();

  const urlIds = useMemo(() => {
    const raw = searchParams.get('ids');
    if (!raw) return [];
    return raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
  }, [searchParams]);

  const activeIds = urlIds.length >= 2 ? urlIds : storedIds;

  const [maxTotalMonthlyCost, setMaxTotalMonthlyCost] = useState<string>('');
  const [targetAreaSqft, setTargetAreaSqft] = useState<string>('');
  const [neighborhood, setNeighborhood] = useState<string>('');
  const [preferredFurnishing, setPreferredFurnishing] = useState<string>('');

  const { data, isLoading, isError, error } = useCompareProperties(activeIds, {
    maxTotalMonthlyCost: maxTotalMonthlyCost ? Number(maxTotalMonthlyCost) : undefined,
    targetAreaSqft: targetAreaSqft ? Number(targetAreaSqft) : undefined,
    neighborhood: neighborhood || undefined,
    preferredFurnishing: preferredFurnishing || undefined,
  });

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <h1 className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
            Compare Residences (2–4 Listings)
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Side-by-side canonical cost totals, specifications, and transparent multi-factor ranking.
          </p>
        </div>
        <Link
          href="/properties"
          className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium transition-colors duration-150 hover:bg-[var(--bg-muted)]"
        >
          Manage Selection
        </Link>
      </div>

      {activeIds.length < 2 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center shadow-sm">
          <h2 className="text-lg font-bold">Select 2 to 4 listings to compare</h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Use the Compare button on any property card in Explore to inspect residences side by side.
          </p>
          <Link
            href="/properties"
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white hover:bg-[var(--accent-btn-hover)]"
          >
            Browse Explore Catalog
          </Link>
        </div>
      ) : (
        <>
          <section
            aria-label="Preference weighting controls"
            className="grid gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label htmlFor="cmp-budget" className="block text-xs font-medium text-[var(--text-secondary)]">
                Target Monthly Cap (BDT)
              </label>
              <div className="rw-focus-line mt-1.5">
                <input
                  id="cmp-budget"
                  type="number"
                  min={0}
                  step={500}
                  value={maxTotalMonthlyCost}
                  onChange={(e) => setMaxTotalMonthlyCost(e.target.value)}
                  placeholder="e.g. 35000"
                  className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label htmlFor="cmp-size" className="block text-xs font-medium text-[var(--text-secondary)]">
                Target Size (sqft)
              </label>
              <div className="rw-focus-line mt-1.5">
                <input
                  id="cmp-size"
                  type="number"
                  min={100}
                  step={50}
                  value={targetAreaSqft}
                  onChange={(e) => setTargetAreaSqft(e.target.value)}
                  placeholder="e.g. 1000"
                  className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label htmlFor="cmp-area" className="block text-xs font-medium text-[var(--text-secondary)]">
                Preferred Neighborhood
              </label>
              <div className="rw-focus-line mt-1.5">
                <select
                  id="cmp-area"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
                >
                  <option value="">No preference</option>
                  {DHAKA_NEIGHBORHOODS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="cmp-furnishing" className="block text-xs font-medium text-[var(--text-secondary)]">
                Preferred Furnishing
              </label>
              <div className="rw-focus-line mt-1.5">
                <select
                  id="cmp-furnishing"
                  value={preferredFurnishing}
                  onChange={(e) => setPreferredFurnishing(e.target.value)}
                  className="w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
                >
                  <option value="">Any</option>
                  <option value="FURNISHED">Furnished</option>
                  <option value="SEMI_FURNISHED">Semi-furnished</option>
                  <option value="UNFURNISHED">Unfurnished</option>
                </select>
              </div>
            </div>
          </section>

          {isLoading ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
              Evaluating comparison matrix...
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm text-red-900"
            >
              {error instanceof Error ? error.message : 'Unable to compare selected properties.'}
            </div>
          ) : data?.data ? (
            <>
              <ComparisonTable
                properties={data.data.properties}
                rankings={data.data.rankings}
                onRemove={urlIds.length === 0 ? toggle : undefined}
              />
              <p className="text-xs text-[var(--text-secondary)]">{data.meta.scoringNote}</p>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-secondary)]">
          Loading comparison matrix...
        </div>
      }
    >
      <CompareContent />
    </Suspense>
  );
}
