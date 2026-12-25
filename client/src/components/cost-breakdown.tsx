import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatBdtFromMinor } from '@/lib/formatting';
import type { CostBreakdownDTO } from '@/lib/schemas';

export function CostBreakdown({ costs }: { costs: CostBreakdownDTO }) {
  return (
    <section
      aria-labelledby="cost-breakdown-heading"
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="cost-breakdown-heading" className="text-lg font-semibold text-[var(--text-primary)]">
            Canonical Financial Breakdown
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Calculated deterministically in integer minor units. Unprovided charges remain flagged rather than assumed zero.
          </p>
        </div>
        {!costs.isIncompleteMonthlyEstimate && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-teal-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-teal-strong)]">
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
            <span>Complete Estimate</span>
          </span>
        )}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <h3 className="text-xs font-medium text-[var(--text-secondary)]">
            Estimated monthly total
          </h3>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatBdtFromMinor(costs.totalMonthlyCost, costs.currency)}
          </p>
          <dl className="mt-3.5 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--text-secondary)]">Base rent</dt>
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
              <dt className="text-[var(--text-secondary)]">Est. utilities</dt>
              <dd className="font-medium tabular-nums">
                {formatBdtFromMinor(costs.estimatedMonthlyUtilities, costs.currency)}
              </dd>
            </div>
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
