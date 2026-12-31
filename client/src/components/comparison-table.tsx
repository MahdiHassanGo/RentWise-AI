'use client';

import { motion } from 'framer-motion';
import { Award, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AMENITY_LABELS, formatBdtFromMinor, formatEnumLabel } from '@/lib/formatting';
import type { PropertyDTO, RankingResult } from '@/lib/schemas';
import { ARCHITECT_EASE } from './motion-primitives';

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
  const [openTicketId, setOpenTicketId] = useState<string | null>(
    rankings[0]?.propertyId ?? null,
  );

  useEffect(() => {
    if (!openTicketId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenTicketId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openTicketId]);

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
        <table className="rw-comparison w-full min-w-[680px] border-collapse text-left text-sm">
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
                      {p.imageUrls[0] && (
                        <img src={p.imageUrls[0]} alt="" className="mb-3 h-28 w-full rounded-xl object-cover" />
                      )}
                      {isBest && (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-btn)] px-2.5 py-0.5 text-[11px] font-medium text-white">
                          <Award className="h-3 w-3" strokeWidth={1.65} aria-hidden="true" />
                          <span>Best match</span>
                        </span>
                      )}
                      <div>
                        <Link
                          href={`/properties/${p.id}`}
                          className="rw-built-underline text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-teal-strong)]"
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
                Match score
              </th>
              {properties.map((p) => {
                const rank = rankMap.get(p.id);
                const pct = rank ? Math.round(rank.preferenceMatchScore * 100) : null;
                return (
                  <td key={p.id} className="p-4 tabular-nums">
                    {pct !== null ? (
                      <div className="space-y-1.5">
                        <span className="font-semibold text-[var(--accent-teal-strong)]">
                          {pct} / 100
                        </span>
                        <div className="h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.45, ease: ARCHITECT_EASE }}
                            style={{
                              width: `${pct}%`,
                              backgroundColor:
                                rank?.preferenceMatchScore === topScore
                                  ? 'var(--brand-cobalt)'
                                  : 'var(--brand-cerulean)',
                              transformOrigin: 'left center',
                            }}
                            className="h-full rounded-full"
                          />
                        </div>
                      </div>
                    ) : (
                      'N/A'
                    )}
                  </td>
                );
              })}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-medium text-[var(--text-secondary)]">
                Monthly estimate
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 font-semibold tabular-nums text-[var(--text-primary)]">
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
                Move-in estimate
              </th>
              {properties.map((p) => (
                <td key={p.id} className="p-4 font-medium tabular-nums">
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

      {/* 11. Row to ticket: expandable ranking breakdown tickets */}
      {rankings.length > 0 && (
        <section
          aria-label="Ranking criterion explanations"
          className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] px-5 py-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              How each home scored
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              Select a home for details
            </span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {rankings.map((rank) => {
              const prop = properties.find((p) => p.id === rank.propertyId);
              const score = Math.round(rank.preferenceMatchScore * 100);
              const isOpen = openTicketId === rank.propertyId;
              const isBest = rank.preferenceMatchScore === topScore && topScore > 0;
              return (
                <div key={rank.propertyId}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenTicketId(isOpen ? null : rank.propertyId)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--bg-canvas)] cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          isBest ? 'bg-[var(--brand-cobalt)]' : 'bg-[var(--brand-cerulean)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {prop?.title ?? rank.propertyId}
                      </span>
                      {prop && (
                        <span className="hidden text-xs text-[var(--text-secondary)] sm:inline">
                          {prop.neighborhood}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="rounded-md bg-[var(--bg-teal-soft)] px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums text-[var(--accent-teal-strong)]">
                        {score}/100
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        strokeWidth={1.65}
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  <div className="rw-ticket-panel" data-open={isOpen ? 'true' : 'false'}>
                    <div className="rw-ticket-inner">
                      <div className="mx-5 rw-ticket-perforation" aria-hidden="true" />
                      <div className="bg-[var(--bg-canvas)]/70 px-5 py-4 text-xs">
                        <ul className="space-y-1.5 text-[var(--text-secondary)]">
                          {rank.criteria.map((c, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span
                                className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--brand-cerulean)]"
                                aria-hidden="true"
                              />
                              <span>{c.explanation}</span>
                            </li>
                          ))}
                        </ul>
                        {rank.missingDataPenalties.length > 0 && (
                          <p className="mt-3 rounded-md bg-[var(--accent-amber-bg)] px-2.5 py-1.5 font-medium text-[var(--accent-amber-ink)]">
                            Missing data penalty: {rank.missingDataPenalties.join(', ')}
                          </p>
                        )}
                        {prop && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              Monthly: {formatBdtFromMinor(prop.costs.totalMonthlyCost, prop.currency)} · Move-in:{' '}
                              {formatBdtFromMinor(prop.costs.estimatedMoveInCost, prop.currency)}
                            </span>
                            <Link
                              href={`/properties/${prop.id}`}
                              className="rw-built-underline font-medium text-[var(--accent-teal-strong)]"
                            >
                              View home
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
