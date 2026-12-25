'use client';

import Link from 'next/link';
import { ArrowUpRight, Bath, BedDouble, Heart, Maximize2, Scale, Star } from 'lucide-react';
import { useState } from 'react';
import {
  attachDirectionFillHandlers,
  SwellingRingDot,
  ViewfinderBrackets,
} from './motion-primitives';
import { useAuth } from '@/hooks/useAuth';
import { useFavorites } from '@/hooks/useFavorites';
import { useCompareIds } from '@/lib/compare-store';
import { formatBdtFromMinor, formatEnumLabel } from '@/lib/formatting';
import type { PropertyDTO } from '@/lib/schemas';

export function PropertyCard({ property }: { property: PropertyDTO }) {
  const { user } = useAuth();
  const { favoriteIds, toggleFavorite } = useFavorites();
  const { ids: compareIds, toggle: toggleCompare, maxCompare } = useCompareIds();
  const [favBurst, setFavBurst] = useState(0);
  const fillHandlers = attachDirectionFillHandlers();

  const isFav = favoriteIds.has(property.id);
  const isCompared = compareIds.includes(property.id);
  const compareDisabled = !isCompared && compareIds.length >= maxCompare;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--brand-cerulean)]">
      <div className="rw-viewfinder relative aspect-[3/2] w-full overflow-hidden bg-[var(--bg-muted)]">
        <ViewfinderBrackets color="var(--brand-cream)" />
        <img
          src={property.imageUrls[0] ?? '/images/properties/apt-1.jpg'}
          alt={`${property.title} residential interior and exterior photo in ${property.neighborhood}`}
          className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
              property.status === 'AVAILABLE'
                ? 'bg-[var(--accent-btn)] text-white'
                : 'bg-[var(--danger-solid)] text-white'
            }`}
          >
            <SwellingRingDot
              className={property.status === 'AVAILABLE' ? 'text-[var(--brand-chartreuse)]' : 'text-white/80'}
            />
            <span>{property.status === 'AVAILABLE' ? 'Available' : 'Unavailable'}</span>
          </span>
          <span className="rounded-md bg-[var(--bg-surface)]/95 px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]">
            {formatEnumLabel(property.furnishing)}
          </span>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => {
              toggleFavorite(property.id);
              setFavBurst((n) => n + 1);
            }}
            aria-label={isFav ? `Remove ${property.title} from saved` : `Save ${property.title}`}
            aria-pressed={isFav}
            className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-sm transition-transform duration-150 hover:bg-[var(--bg-surface)] active:scale-95 cursor-pointer"
          >
            {favBurst > 0 && (
              <span
                key={favBurst}
                aria-hidden="true"
                className={`rw-swell-once pointer-events-none absolute inset-0 rounded-full ${
                  isFav ? 'text-[#B42318]' : 'text-[var(--accent-teal-strong)]'
                }`}
              />
            )}
            <Heart
              className={`h-4 w-4 transition-colors duration-150 ${isFav ? 'fill-[#B42318] text-[#B42318]' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3.5 p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--accent-teal-strong)]">
              {property.neighborhood} · {formatEnumLabel(property.propertyType)}
            </p>
            <h3 className="mt-1 truncate text-base font-semibold text-[var(--text-primary)]">
              <Link
                href={`/properties/${property.id}`}
                className="rw-built-underline hover:text-[var(--accent-teal-strong)]"
              >
                {property.title}
              </Link>
            </h3>
          </div>
          {property.reviewStats.averageRating !== null && (
            <div className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--brand-chartreuse)]/70 bg-[var(--accent-amber-bg)] px-2 py-1 text-xs font-medium tabular-nums text-[var(--accent-amber-ink)]">
              <Star className="h-3.5 w-3.5 fill-[#CFD661] text-[#4E5617] dark:text-[#CFD661]" aria-hidden="true" />
              <span>{property.reviewStats.averageRating.toFixed(1)}</span>
              <span className="opacity-75">({property.reviewStats.approvedCount})</span>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-[var(--text-secondary)]">Est. Monthly Total</span>
            <span className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {formatBdtFromMinor(property.costs.totalMonthlyCost, property.currency)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>Base Monthly Rent</span>
            <span className="font-medium tabular-nums text-[var(--text-primary)]">
              {formatBdtFromMinor(property.costs.monthlyRent, property.currency)}/mo
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-3 gap-2 border-y border-[var(--border-subtle)] py-2.5 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <BedDouble className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
            <dd className="font-medium tabular-nums">
              {property.bedrooms === 0 ? 'Studio' : `${property.bedrooms} Bed`}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Bath className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
            <dd className="font-medium tabular-nums">{property.bathrooms} Bath</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Maximize2 className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
            <dd className="font-medium tabular-nums">{property.areaSqft.toLocaleString()} sqft</dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center gap-2 pt-1">
          <Link
            href={`/properties/${property.id}`}
            {...fillHandlers}
            className="rw-dir-fill inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-btn)] px-3.5 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98]"
          >
            <span>View Details</span>
            <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
          </Link>
          <button
            type="button"
            disabled={compareDisabled}
            onClick={() => toggleCompare(property.id)}
            aria-pressed={isCompared}
            title={compareDisabled ? `Maximum ${maxCompare} properties in compare` : 'Toggle comparison selection'}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              isCompared
                ? 'border-[var(--accent-teal-strong)] bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            <Scale className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
            <span>{isCompared ? 'Selected' : 'Compare'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
