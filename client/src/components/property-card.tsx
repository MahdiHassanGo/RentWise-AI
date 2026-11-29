'use client';

import Link from 'next/link';
import { ArrowUpRight, Bath, BedDouble, Heart, Maximize2, Scale, Star } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useFavorites } from '@/hooks/useFavorites';
import { useCompareIds } from '@/lib/compare-store';
import { formatBdtFromMinor, formatEnumLabel } from '@/lib/formatting';
import type { PropertyDTO } from '@/lib/schemas';

export function PropertyCard({ property }: { property: PropertyDTO }) {
  const { user } = useAuth();
  const { favoriteIds, toggleFavorite } = useFavorites();
  const { ids: compareIds, toggle: toggleCompare, maxCompare } = useCompareIds();

  const isFav = favoriteIds.has(property.id);
  const isCompared = compareIds.includes(property.id);
  const compareDisabled = !isCompared && compareIds.length >= maxCompare;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-[3/2] w-full overflow-hidden bg-[var(--bg-muted)]">
        <img
          src={property.imageUrls[0] ?? '/images/properties/apt-1.jpg'}
          alt={`${property.title} residential interior and exterior photo in ${property.neighborhood}`}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${
              property.status === 'AVAILABLE'
                ? 'bg-[#0F766E] text-white'
                : 'bg-slate-800/90 text-white'
            }`}
          >
            {property.status === 'AVAILABLE' ? 'Available' : 'Unavailable'}
          </span>
          <span className="rounded-full bg-[var(--bg-surface)]/95 px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] shadow-sm">
            {formatEnumLabel(property.furnishing)}
          </span>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => toggleFavorite(property.id)}
            aria-label={isFav ? `Remove ${property.title} from saved` : `Save ${property.title}`}
            aria-pressed={isFav}
            className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-md transition-colors hover:bg-[var(--bg-surface)] cursor-pointer"
          >
            <Heart
              className={`h-5 w-5 ${isFav ? 'fill-[#0F766E] text-[#0F766E]' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3.5 p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-teal-strong)]">
              {property.neighborhood} · {formatEnumLabel(property.propertyType)}
            </p>
            <h3 className="mt-1 truncate text-base font-bold text-[var(--text-primary)]">
              <Link href={`/properties/${property.id}`} className="hover:text-[var(--accent-teal-strong)]">
                {property.title}
              </Link>
            </h3>
          </div>
          {property.reviewStats.averageRating !== null && (
            <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-semibold tabular-nums">
              <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
              <span>{property.reviewStats.averageRating.toFixed(1)}</span>
              <span className="text-[var(--text-secondary)]">({property.reviewStats.approvedCount})</span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Est. Monthly Total</span>
            <span className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
              {formatBdtFromMinor(property.costs.totalMonthlyCost, property.currency)}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>Base Monthly Rent</span>
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {formatBdtFromMinor(property.costs.monthlyRent, property.currency)}/mo
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-3 gap-2 border-y border-[var(--border-subtle)] py-2.5 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <BedDouble className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" aria-hidden="true" />
            <dd className="tabular-nums font-medium">
              {property.bedrooms === 0 ? 'Studio' : `${property.bedrooms} Bed`}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Bath className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" aria-hidden="true" />
            <dd className="tabular-nums font-medium">{property.bathrooms} Bath</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Maximize2 className="h-4 w-4 shrink-0 text-[var(--accent-teal-strong)]" aria-hidden="true" />
            <dd className="tabular-nums font-medium">{property.areaSqft.toLocaleString()} sqft</dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center gap-2 pt-1">
          <Link
            href={`/properties/${property.id}`}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F766E] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59]"
          >
            <span>View Details</span>
            <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
          <button
            type="button"
            disabled={compareDisabled}
            onClick={() => toggleCompare(property.id)}
            aria-pressed={isCompared}
            title={compareDisabled ? `Maximum ${maxCompare} properties in compare` : 'Toggle comparison selection'}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
              isCompared
                ? 'border-[var(--accent-teal-strong)] bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            <Scale className="h-4 w-4" aria-hidden="true" />
            <span>{isCompared ? 'Selected' : 'Compare'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
