'use client';

import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { formatBdtFromMinor } from '@/lib/formatting';
import type { CostBreakdownDTO } from '@/lib/schemas';
import { ARCHITECT_EASE } from './motion-primitives';

type CostKey = 'rent' | 'service' | 'utilities';

export function CostBreakdown({ costs }: { costs: CostBreakdownDTO }) {
  const [selectedKey, setSelectedKey] = useState<CostKey | null>(null);

  const rentNum = costs.monthlyRent ?? 0;
  const serviceNum = costs.serviceCharge ?? 0;
  const utilitiesNum = costs.estimatedMonthlyUtilities ?? 0;
  const sumKnown = rentNum + serviceNum + utilitiesNum;
  const total = Math.max(costs.totalMonthlyCost ?? sumKnown, 1);
  const rentPct = Math.round((rentNum / total) * 100);
  const servicePct = Math.round((serviceNum / total) * 100);
  const utilitiesPct = utilitiesNum > 0 ? Math.max(0, 100 - rentPct - servicePct) : 0;

  const parts: Array<{
    key: CostKey;
    label: string;
    value: number | null;
    numeric: number;
    pct: number;
    color: string;
    swatchRing: string;
  }> = [
    {
      key: 'rent',
      label: 'Base rent',
      value: costs.monthlyRent,
      numeric: rentNum,
      pct: rentPct,
      color: 'var(--brand-cobalt)',
      swatchRing: 'var(--brand-cobalt)',
    },
    {
      key: 'service',
      label: 'Service charge',
      value: costs.serviceCharge,
      numeric: serviceNum,
      pct: servicePct,
      color: 'var(--brand-cerulean)',
      swatchRing: 'var(--brand-cerulean)',
    },
    {
      key: 'utilities',
      label: 'Est. utilities',
      value: costs.estimatedMonthlyUtilities,
      numeric: utilitiesNum,
      pct: utilitiesPct,
      color: 'var(--brand-chartreuse)',
      swatchRing: '#7A8320',
    },
  ];

  return (
    <section
      aria-labelledby="cost-breakdown-heading"
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="cost-breakdown-heading" className="text-lg font-semibold text-[var(--text-primary)]">
            Canonical Financial Breakdown
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Monthly and upfront charges calculated together in {costs.currency}.
          </p>
        </div>
        {!costs.isIncompleteMonthlyEstimate && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-teal-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-teal-strong)]">
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
            <span>Complete Estimate</span>
          </span>
        )}
      </div>

      {/* 3. Colour select: interactive cost-series swatch legend + proportional stacked bar */}
      <div className="mt-5 space-y-2.5">
        <div
          className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]"
          role="img"
          aria-label={parts.map((p) => `${p.label}: ${p.pct}%`).join(', ')}
        >
          {parts.map((part) => {
            const dimmed = selectedKey !== null && selectedKey !== part.key;
            return (
              <motion.div
                key={part.key}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1, opacity: dimmed ? 0.28 : 1 }}
                transition={{ duration: 0.45, ease: ARCHITECT_EASE }}
                style={{
                  width: `${Math.max((part.numeric / total) * 100, part.numeric > 0 ? 1.5 : 0)}%`,
                  backgroundColor: part.color,
                  transformOrigin: 'left center',
                }}
                className="h-full first:rounded-l-full last:rounded-r-full"
              />
            );
          })}
        </div>

        <div
          role="radiogroup"
          aria-label="Highlight monthly cost component"
          className="flex flex-wrap items-center gap-2"
        >
          {parts.map((part) => {
            const active = selectedKey === part.key;
            return (
              <button
                key={part.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedKey(active ? null : part.key)}
                className={`relative inline-flex min-h-8 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'border-[var(--accent-teal-strong)] bg-[var(--bg-teal-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="relative inline-flex h-3 w-3 shrink-0 items-center justify-center">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: part.color }}
                  />
                  {active && (
                    <motion.span
                      layoutId="cost-swatch-ring"
                      transition={{ duration: 0.2, ease: ARCHITECT_EASE }}
                      className="absolute -inset-0.5 rounded-full border-2"
                      style={{ borderColor: part.swatchRing }}
                    />
                  )}
                </span>
                <span>{part.label}</span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">{part.pct}%</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <h3 className="text-xs font-medium text-[var(--text-secondary)]">
            Estimated monthly total
          </h3>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatBdtFromMinor(costs.totalMonthlyCost, costs.currency)}
          </p>
          <dl className="mt-3.5 space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-sm">
            {parts.map((part) => {
              const highlighted = selectedKey === part.key;
              const dimmed = selectedKey !== null && !highlighted;
              return (
                <div
                  key={part.key}
                  className={`flex justify-between rounded-md px-1.5 py-0.5 transition-opacity duration-150 ${
                    highlighted ? 'bg-[var(--bg-teal-soft)]' : ''
                  } ${dimmed ? 'opacity-45' : 'opacity-100'}`}
                >
                  <dt className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: part.color }}
                      aria-hidden="true"
                    />
                    <span>{part.label}</span>
                  </dt>
                  <dd className="font-medium tabular-nums text-[var(--text-primary)]">
                    {formatBdtFromMinor(part.value, costs.currency)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <h3 className="text-xs font-medium text-[var(--text-secondary)]">
            Estimated upfront move-in
          </h3>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatBdtFromMinor(costs.estimatedMoveInCost, costs.currency)}
          </p>
          <dl className="mt-3.5 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--text-secondary)]">First month rent</dt>
              <dd className="font-medium tabular-nums">
                {formatBdtFromMinor(costs.monthlyRent, costs.currency)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-secondary)]">Service charge</dt>
              <dd className="font-medium tabular-nums">
                {formatBdtFromMinor(costs.serviceCharge, costs.currency)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-secondary)]">Security deposit</dt>
              <dd className="font-medium tabular-nums">
                {formatBdtFromMinor(costs.securityDeposit, costs.currency)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--text-secondary)]">One-time fee</dt>
              <dd className="font-medium tabular-nums">
                {formatBdtFromMinor(costs.oneTimeFee, costs.currency)}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {(costs.isIncompleteMonthlyEstimate || costs.isIncompleteMoveInEstimate) && (
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[var(--brand-chartreuse)]/60 bg-[var(--accent-amber-bg)] p-3.5 text-xs text-[var(--accent-amber-ink)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
          <span>
            Incomplete cost fields detected ({costs.missingCostFields.join(', ')}). Confirm exact fees directly with the property provider before signing.
          </span>
        </div>
      )}
    </section>
  );
}
