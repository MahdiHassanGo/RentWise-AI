'use client';

import { FileText, RefreshCw } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { apiFetch } from '@/lib/api';
import type { ReviewSummaryPayload } from '@/lib/schemas';

export function ReviewSummaryCard({ propertyId }: { propertyId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['property-summary', propertyId],
    queryFn: () => apiFetch<{ data: ReviewSummaryPayload }>(`/properties/${propertyId}/summary`),
  });

  const refreshMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ data: ReviewSummaryPayload }>(`/properties/${propertyId}/summary/refresh`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['property-summary', propertyId], res);
    },
  });

  const payload = data?.data;

  return (
    <section
      aria-labelledby="review-summary-heading"
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-teal-soft)] p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
          <h2 id="review-summary-heading" className="text-lg font-semibold text-[var(--text-primary)]">
            AI Resident Feedback Synthesis
          </h2>
        </div>
        {user && payload && payload.approvedReviewCount > 0 && (
          <button
            type="button"
            disabled={refreshMutation.isPending}
            onClick={() => refreshMutation.mutate()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-muted)] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshMutation.isPending ? 'animate-spin' : ''}`}
              strokeWidth={1.65}
              aria-hidden="true"
            />
            <span>{refreshMutation.isPending ? 'Refreshing...' : 'Generate / Refresh Summary'}</span>
          </button>
        )}
      </div>

      {refreshMutation.isError && (
        <p className="mt-2 text-xs text-[var(--danger)]" role="alert">
          {refreshMutation.error instanceof Error
            ? refreshMutation.error.message
            : 'Unable to refresh summary right now.'}
        </p>
      )}

      {isLoading && (
        <p className="mt-3 text-sm text-[var(--text-secondary)]">Checking verified feedback synthesis...</p>
      )}

      {!isLoading && payload?.status === 'NO_REVIEWS' && (
        <p className="mt-3 text-sm text-[var(--text-secondary)]">
          No approved reviews yet for this residence. A synthesis appears once moderated resident feedback is published.
        </p>
      )}

      {!isLoading && payload?.status === 'PENDING' && (
        <p className="mt-3 text-sm text-[var(--text-secondary)]">
          {payload.approvedReviewCount} approved review(s) available.{' '}
          {user
            ? 'Click "Generate / Refresh Summary" to synthesize strengths and tradeoffs from verified reviews.'
            : 'Sign in to synthesize feedback, or inspect individual reviews below.'}
        </p>
      )}

      {!isLoading && payload?.status === 'READY' && payload.summary && (
        <div className="mt-4 space-y-4">
          {payload.summary.lowSampleNotice && (
            <p className="rounded-lg bg-[var(--accent-amber-bg)] px-3.5 py-2 text-xs font-medium text-[var(--accent-amber-ink)]">
              Small sample notice: derived from fewer than 3 approved reviews ({payload.summary.reviewCount}).
            </p>
          )}
          <p className="text-sm leading-relaxed text-[var(--text-primary)]">{payload.summary.overview}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h3 className="text-xs font-semibold text-[var(--accent-teal-strong)]">
                Reported strengths
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm text-[var(--text-secondary)]">
                {payload.summary.pros.map((pro, idx) => (
                  <li key={idx}>• {pro}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h3 className="text-xs font-semibold text-[var(--accent-amber-ink)]">
                Watchouts & tradeoffs
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm text-[var(--text-secondary)]">
                {payload.summary.cons.map((con, idx) => (
                  <li key={idx}>• {con}</li>
                ))}
              </ul>
            </div>
          </div>
          <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            Evidence reviews cited: {payload.summary.evidenceReviewIds.length} · Rating{' '}
            {payload.summary.averageRating.toFixed(1)}/5 ({payload.summary.modelVersion})
          </p>
        </div>
      )}
    </section>
  );
}
