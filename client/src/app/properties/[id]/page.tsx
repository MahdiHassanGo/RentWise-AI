'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Bath,
  BedDouble,
  Heart,
  Maximize2,
  MessageSquareText,
  Scale,
  Train,
  Volume2,
} from 'lucide-react';
import { CostBreakdown } from '@/components/cost-breakdown';
import { SplitActionButton, SwellingRingDot } from '@/components/motion-primitives';
import { PropertyGallery } from '@/components/property-gallery';
import { ReviewSection } from '@/components/review-carousel';
import { ReviewSummaryCard } from '@/components/review-summary';
import { useAuth } from '@/hooks/useAuth';
import { useFavorites } from '@/hooks/useFavorites';
import { usePropertyDetail } from '@/hooks/useProperties';
import { useCompareIds } from '@/lib/compare-store';
import { AMENITY_LABELS, formatBdtFromMinor, formatEnumLabel } from '@/lib/formatting';

export default function PropertyDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { user } = useAuth();
  const { favoriteIds, toggleFavorite } = useFavorites();
  const { ids: compareIds, toggle: toggleCompare } = useCompareIds();
  const { data, isLoading, isError } = usePropertyDetail(id);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[var(--text-secondary)]">
        Loading residence details...
      </div>
    );
  }

  if (isError || !data?.data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Property not found</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          This residence may currently be unpublished or archived.
        </p>
        <Link
          href="/properties"
          className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white hover:bg-[var(--accent-btn-hover)]"
        >
          Back to Explore
        </Link>
      </div>
    );
  }

  const property = data.data;
  const isFav = favoriteIds.has(property.id);
  const isCompared = compareIds.includes(property.id);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="text-xs font-medium text-[var(--text-secondary)]">
        <Link href="/properties" className="rw-built-underline hover:text-[var(--accent-teal-strong)]">
          Explore
        </Link>{' '}
        / <span>{property.neighborhood}</span> /{' '}
        <span className="font-semibold text-[var(--text-primary)]">{property.title}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <PropertyGallery title={property.title} imageUrls={property.imageUrls} />

        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium ${
                property.status === 'AVAILABLE'
                  ? 'bg-[var(--accent-btn)] text-white'
                  : 'bg-[var(--danger-solid)] text-white'
              }`}
            >
              <SwellingRingDot
                live={property.status === 'AVAILABLE'}
                className={property.status === 'AVAILABLE' ? 'text-[var(--brand-chartreuse)]' : 'text-white/80'}
              />
              <span>{property.status === 'AVAILABLE' ? 'Available' : 'Unavailable'}</span>
            </span>
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              Min lease: {property.minimumLeaseMonths} months
            </span>
          </div>

          <div>
            <p className="text-xs font-medium text-[var(--accent-teal-strong)]">
              {property.neighborhood}, {property.city} · {formatEnumLabel(property.propertyType)}
            </p>
            <h1 className="mt-1.5 text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
              {property.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {property.description}
            </p>
          </div>

          {/* Highlight Monthly & Move-In Summary Card */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Est. Monthly Total</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatBdtFromMinor(property.costs.totalMonthlyCost, property.currency)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Est. Move-In Upfront</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {formatBdtFromMinor(property.costs.estimatedMoveInCost, property.currency)}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm shadow-sm">
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Bedrooms</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-bold tabular-nums">
                <BedDouble className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                {property.bedrooms === 0 ? 'Studio' : property.bedrooms}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Bathrooms</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-bold tabular-nums">
                <Bath className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                {property.bathrooms}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Floor Area</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-bold tabular-nums">
                <Maximize2 className="h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
                {property.areaSqft.toLocaleString()} sqft
              </dd>
            </div>
          </dl>

          <div className="grid gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs shadow-sm sm:grid-cols-2">
            <div className="flex items-start gap-2.5">
              <Train className="mt-0.5 h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[var(--text-primary)] tabular-nums">
                  Est. Transit Distance: {property.estimatedTransitDistanceM} m
                </p>
                <p className="text-[var(--text-secondary)]">Indicative figure; verify walking route</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Volume2 className="mt-0.5 h-4 w-4 text-[var(--accent-teal-strong)]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Est. Ambient Noise: {formatEnumLabel(property.estimatedNoiseLevel)}
                </p>
                <p className="text-[var(--text-secondary)]">Illustrative indicator; confirm on site</p>
              </div>
            </div>
            <div>
              <span className="font-semibold">Furnishing:</span> {formatEnumLabel(property.furnishing)}
            </div>
            <div>
              <span className="font-semibold">Pet Policy:</span>{' '}
              {property.petsAllowed ? 'Pets allowed' : 'No pets permitted'}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {property.amenities.map((a) => (
              <span
                key={a}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium"
              >
                {AMENITY_LABELS[a] ?? formatEnumLabel(a)}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <SplitActionButton
              href={`/chat?propertyId=${property.id}`}
              label="Ask AI Advisor about this listing"
              icon={<MessageSquareText className="h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />}
              menuLabel="Quick AI Advisor prompts for this listing"
              options={[
                {
                  label: 'Cost & move-in breakdown',
                  description: 'Review monthly fees, deposit, and missing items',
                  href: `/chat?propertyId=${property.id}`,
                },
                {
                  label: 'Compare with alternatives',
                  description: 'Evaluate nearby options in the comparison matrix',
                  href: `/compare`,
                },
                {
                  label: 'Explore more in area',
                  description: `Browse other homes in ${property.neighborhood}`,
                  href: `/properties?neighborhood=${encodeURIComponent(property.neighborhood)}`,
                },
              ]}
            />
            <button
              type="button"
              onClick={() => toggleCompare(property.id)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium transition-colors duration-150 hover:bg-[var(--bg-muted)] cursor-pointer"
            >
              <Scale className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
              <span>{isCompared ? 'In Compare List' : 'Add to Compare'}</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={() => toggleFavorite(property.id)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <Heart
                  className={`h-4 w-4 ${isFav ? 'fill-[#B42318] text-[#B42318]' : ''}`}
                  strokeWidth={1.65}
                  aria-hidden="true"
                />
                <span>{isFav ? 'Saved' : 'Save'}</span>
              </button>
            )}
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            Updated: {new Date(property.updatedAt).toLocaleDateString()} · Move-in ready:{' '}
            {property.availableFrom ? new Date(property.availableFrom).toLocaleDateString() : 'Confirm with provider'}
          </p>
        </div>
      </div>

      <CostBreakdown costs={property.costs} />
      <ReviewSummaryCard propertyId={property.id} />
      <ReviewSection propertyId={property.id} />
    </div>
  );
}
