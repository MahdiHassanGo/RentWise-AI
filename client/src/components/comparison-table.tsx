'use client';

import Link from 'next/link';
import { Award } from 'lucide-react';
import { AMENITY_LABELS, formatBdtFromMinor, formatEnumLabel } from '@/lib/formatting';
import type { PropertyDTO, RankingResult } from '@/lib/schemas';

export function ComparisonTable({
  properties,
  rankings,
  onRemove,
}: {
  properties: PropertyDTO[];
  rankings: RankingResult[];
  onRemove?: (id: string) => void;
}) {
  const rankMap = new Map(rankings.map((r) => [r.propertyId, r]));
  const topScore = rankings[0]?.preferenceMatchScore ?? 0;

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]">
              <th scope="col" className="w-52 p-4 font-semibold text-[var(--text-primary)]">
                Attribute
              </th>
              {properties.map((p) => {
                const rank = rankMap.get(p.id);
                const isBest = rank && rank.preferenceMatchScore === topScore && topScore > 0;
                return (
                  <th key={p.id} scope="col" className="p-4 align-top">
                    <div className="space-y-1.5">
                      {isBest && (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-btn)] px-2.5 py-0.5 text-[11px] font-medium text-white">
                          <Award className="h-3 w-3" strokeWidth={1.65} aria-hidden="true" />
                          <span>Top Preference Match</span>
                        </span>
                      )}
                      <div>
                        <Link
                          href={`/properties/${p.id}`}
                          className="text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-teal-strong)]"
                        >
                          {p.title}
                        </Link>
                      </div>
                      <p className="text-xs font-normal text-[var(--text-secondary)]">
                        {p.neighborhood} · {formatEnumLabel(p.propertyType)}
                      </p>
                      {onRemove && (
                        <button
                          type="button"
                          onClick={() => onRemove(p.id)}
                          className="text-xs font-medium text-[var(--danger)] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Preference Match Score
              </th>
              {properties.map((p) => {
                const rank = rankMap.get(p.id);
                return (
                  <td key={p.id} className="p-4 tabular-nums font-semibold text-[var(--accent-teal-strong)]">
                    {rank ? `${Math.round(rank.preferenceMatchScore * 100)} / 100` : 'N/A'}
                  </td>
                );
              })}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Estimated Monthly Total
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 tabular-nums font-semibold text-[var(--text-primary)]">
                  {formatBdtFromMinor(p.costs.totalMonthlyCost, p.currency)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Base Monthly Rent
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 tabular-nums">
                  {formatBdtFromMinor(p.costs.monthlyRent, p.currency)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Estimated Upfront Move-In
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 tabular-nums font-medium">
                  {formatBdtFromMinor(p.costs.estimatedMoveInCost, p.currency)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Bedrooms / Baths / Area
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 tabular-nums">
                  {p.bedrooms === 0 ? 'Studio' : `${p.bedrooms} Bed`} · {p.bathrooms} Bath ·{' '}
                  {p.areaSqft.toLocaleString()} sqft
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Furnishing & Min Lease
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4">
                  {formatEnumLabel(p.furnishing)} · {p.minimumLeaseMonths} mo
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Pets & Transit Distance
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 tabular-nums">
                  {p.petsAllowed ? 'Pets allowed' : 'No pets'} · ~{p.estimatedTransitDistanceM} m
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Resident Rating
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 tabular-nums">
                  {p.reviewStats.averageRating !== null
                    ? `${p.reviewStats.averageRating.toFixed(1)} / 5 (${p.reviewStats.approvedCount})`
                    : 'No approved reviews'}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Amenities
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 text-xs leading-relaxed">
                  {p.amenities.map((a) => AMENITY_LABELS[a] ?? formatEnumLabel(a)).join(', ')}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {rankings.length > 0 && (
        <section
          aria-label="Ranking criterion explanations"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {rankings.map((rank) => {
            const prop = properties.find((p) => p.id === rank.propertyId);
            return (
              <div
                key={rank.propertyId}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {prop?.title ?? rank.propertyId}
                  </h3>
                  <span className="rounded-md bg-[var(--bg-teal-soft)] px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums text-[var(--accent-teal-strong)]">
                    {Math.round(rank.preferenceMatchScore * 100)}/100
                  </span>
                </div>
                <ul className="mt-3 space-y-1.5 text-xs text-[var(--text-secondary)]">
                  {rank.criteria.map((c, idx) => (
                    <li key={idx}>• {c.explanation}</li>
                  ))}
                </ul>
                {rank.missingDataPenalties.length > 0 && (
                  <p className="mt-2.5 text-xs font-medium text-[var(--accent-amber-ink)]">
                    Missing data penalty: {rank.missingDataPenalties.join(', ')}
                  </p>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
