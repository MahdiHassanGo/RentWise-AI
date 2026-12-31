'use client';

import Link from 'next/link';
import { Heart, MessageSquareText } from 'lucide-react';
import { CardSlideIn } from '@/components/motion-primitives';
import { PropertyCard } from '@/components/property-card';
import { useAuth } from '@/hooks/useAuth';
import { useFavorites } from '@/hooks/useFavorites';

export default function SavedPage() {
  const { user, loading } = useAuth();
  const { favorites, isLoading, isError, retry } = useFavorites();

  if (loading) {
    return <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-secondary)]">Loading saved residences...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
            <Heart className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-normal text-[var(--text-primary)]">Saved homes</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            Sign in to keep your shortlist across devices.
          </p>
          <Link
            href="/login?next=saved"
            className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white hover:bg-[var(--accent-btn-hover)]"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="rw-banner">
        <div>
          <h1 className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">Saved homes</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Compare your favorites or ask about monthly costs.
          </p>
        </div>
        <Link
          href="/chat"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--accent-teal-strong)] hover:bg-[var(--bg-muted)]"
        >
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          <span>Open AI Advisor</span>
        </Link>
      </div>

      {isLoading ? (
        <p className="text-sm text-[var(--text-secondary)]">Loading saved properties...</p>
      ) : isError ? (
          <p role="alert">Couldn’t load saved homes. <button className="underline" onClick={() => retry()}>Try again</button></p>
      ) : favorites.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center shadow-sm">
          <p className="text-sm text-[var(--text-secondary)]">You have not saved any properties yet.</p>
          <Link
            href="/properties"
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white hover:bg-[var(--accent-btn-hover)]"
          >
            Explore listings
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {favorites.map((p, index) => (
            <CardSlideIn key={p.id} index={index}>
              <PropertyCard property={p} />
            </CardSlideIn>
          ))}
        </div>
      )}
    </div>
  );
}
