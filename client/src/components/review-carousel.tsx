'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import { Star } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { apiFetch } from '@/lib/api';
import { formatEnumLabel } from '@/lib/formatting';
import type { ReviewItem } from '@/lib/schemas';
import { ARCHITECT_EASE } from './motion-primitives';

export function ReviewSection({ propertyId }: { propertyId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(4);
  const [aspect, setAspect] = useState('MAINTENANCE');
  const [content, setContent] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['property-reviews', propertyId],
    queryFn: () =>
      apiFetch<{
        data: {
          reviews: ReviewItem[];
          totalApproved: number;
          averageRating: number | null;
          distribution: Record<string, number>;
        };
      }>(`/properties/${propertyId}/reviews`),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/properties/${propertyId}/reviews`, {
        method: 'POST',
        body: { rating, aspect, content },
      }),
    onSuccess: () => {
      setContent('');
      setSubmittedNotice('Review submitted for moderation. It will appear publicly once approved.');
      void queryClient.invalidateQueries({ queryKey: ['property-reviews', propertyId] });
    },
  });

  const payload = data?.data;

  return (
    <section aria-labelledby="reviews-heading" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="reviews-heading" className="text-xl font-bold text-[var(--text-primary)]">
          Approved Resident Reviews
        </h2>
        {payload && (
          <p className="text-sm text-[var(--text-secondary)] tabular-nums">
            {payload.averageRating !== null
              ? `${payload.averageRating.toFixed(1)} / 5 across ${payload.totalApproved} approved reviews`
              : 'No approved reviews yet'}
          </p>
        )}
      </div>

      {payload && payload.totalApproved > 0 && (
        <div className="grid gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = payload.distribution[String(stars)] ?? 0;
            const pct = payload.totalApproved > 0 ? Math.round((count / payload.totalApproved) * 100) : 0;
            return (
              <div key={stars} className="flex items-center gap-3 text-xs">
                <span className="w-12 font-medium tabular-nums">{stars} star</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ duration: 0.42, ease: ARCHITECT_EASE }}
                    className="h-full origin-left rounded-full bg-[var(--brand-cerulean)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-10 text-right tabular-nums text-[var(--text-secondary)]">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-[var(--text-secondary)]">Loading resident reviews...</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {(payload?.reviews ?? []).map((rev) => (
            <article
              key={rev.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {rev.displayName.replace(/^Demo\s+tenant/i, 'Resident')}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {formatEnumLabel(rev.aspect)} · {new Date(rev.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-md border border-[var(--brand-chartreuse)]/60 bg-[var(--accent-amber-bg)] px-2.5 py-1 text-xs font-medium tabular-nums text-[var(--accent-amber-ink)]">
                  <Star className="h-3.5 w-3.5 fill-[#CFD661] text-[#4E5617] dark:text-[#CFD661]" aria-hidden="true" />
                  <span>{rev.rating}/5</span>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                {rev.content}
              </p>
            </article>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
        <h3 className="text-base font-bold text-[var(--text-primary)]">Share Property Feedback</h3>
        {!user ? (
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Sign in with a verified email address to submit a review. Reviews require administrator moderation before publication.
          </p>
        ) : !user.emailVerified ? (
          <p className="mt-2 text-sm text-[var(--accent-amber-ink)]">
            Verify your email on the Account page before submitting property reviews.
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittedNotice(null);
              submitMutation.mutate();
            }}
            className="mt-4 space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rev-rating" className="block text-xs font-semibold">
                  Rating (1–5)
                </label>
                <select
                  id="rev-rating"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} Stars
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rev-aspect" className="block text-xs font-semibold">
                  Primary Aspect
                </label>
                <select
                  id="rev-aspect"
                  value={aspect}
                  onChange={(e) => setAspect(e.target.value)}
                  className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
                >
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="NOISE">Noise level</option>
                  <option value="TRANSIT">Transit access</option>
                  <option value="UTILITIES">Utilities & backup power</option>
                  <option value="VALUE">Overall value</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="rev-content" className="block text-xs font-medium text-[var(--text-secondary)]">
                Review notes (minimum 15 characters)
              </label>
              <div className="rw-focus-line mt-1.5">
                <textarea
                  id="rev-content"
                  rows={3}
                  minLength={15}
                  maxLength={1200}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Describe factual observations regarding water pressure, maintenance response, elevator reliability, or transit convenience."
                  className="rw-resizing-field w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-sm"
                />
              </div>
            </div>

            {submitMutation.isError && (
              <p role="alert" className="text-xs text-[var(--danger)]">
                {submitMutation.error instanceof Error
                  ? submitMutation.error.message
                  : 'Unable to submit review.'}
              </p>
            )}
            {submittedNotice && (
              <p role="status" className="text-xs font-semibold text-[var(--accent-teal-strong)]">
                {submittedNotice}
              </p>
            )}

            <button
              type="submit"
              disabled={submitMutation.isPending}
              className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-btn-hover)] disabled:opacity-60 cursor-pointer"
            >
              {submitMutation.isPending ? 'Submitting...' : 'Submit for Moderation'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
