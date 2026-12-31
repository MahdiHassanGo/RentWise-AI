'use client';

import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ARCHITECT_EASE } from '@/components/motion-primitives';
import { useAuth } from '@/hooks/useAuth';
import { apiFetch } from '@/lib/api';

export default function AdminPage() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'properties' | 'reviews' | 'index' | 'audit'>('reviews');
  const [openAuditId, setOpenAuditId] = useState<string | null>(null);

  useEffect(() => {
    if (!openAuditId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenAuditId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openAuditId]);

  const propsQuery = useQuery({
    queryKey: ['admin-properties'],
    queryFn: () =>
      apiFetch<{
        data: Array<{
          id: string;
          slug: string;
          title: string;
          neighborhood: string;
          status: string;
          version: number;
        }>;
      }>('/admin/properties?limit=30'),
    enabled: user?.role === 'ADMIN' && tab === 'properties',
  });

  const reviewsQuery = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: () =>
      apiFetch<{
        data: Array<{
          id: string;
          propertyId: string;
          displayName: string;
          rating: number;
          aspect: string;
          content: string;
          moderationStatus: string;
        }>;
      }>('/admin/reviews?status=PENDING&limit=30'),
    enabled: user?.role === 'ADMIN' && tab === 'reviews',
  });

  const jobsQuery = useQuery({
    queryKey: ['admin-jobs'],
    queryFn: () =>
      apiFetch<{
        data: Array<{
          id: string;
          propertyId: string;
          action: string;
          status: string;
          attempts: number;
        }>;
      }>('/admin/index-jobs?limit=30'),
    enabled: user?.role === 'ADMIN' && tab === 'index',
  });

  const auditQuery = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () =>
      apiFetch<{
        data: Array<{
          id: string;
          action: string;
          targetType: string;
          outcome: string;
          requestId: string;
          createdAt: string;
        }>;
      }>('/admin/audit?limit=30'),
    enabled: user?.role === 'ADMIN' && tab === 'audit',
  });

  const moderateMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      apiFetch(`/admin/reviews/${id}/moderation`, {
        method: 'POST',
        body: { decision },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/admin/properties/${id}`, {
        method: 'PATCH',
        body: { status },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-properties'] });
    },
  });

  const retryJobsMutation = useMutation({
    mutationFn: () => apiFetch('/admin/index-jobs/retry', { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-jobs'] });
    },
  });

  const current = { properties: propsQuery, reviews: reviewsQuery, index: jobsQuery, audit: auditQuery }[tab];
  const actionError = { properties: toggleStatusMutation, reviews: moderateMutation, index: retryJobsMutation, audit: null }[tab]?.error;

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[var(--text-secondary)]">Loading...</div>;
  }

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8">
          <h1 className="font-display text-3xl font-normal">Admin access required</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Administrator credentials verified with MFA are required to access governance tools.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="rw-banner"><div>
        <h1 className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
          Manage RentWise
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage listings and reviews, refresh the search index and check recent activity.
        </p></div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {(
          [
            ['reviews', 'Review queue'],
            ['properties', 'Properties'],
            ['index', 'Search index'],
            ['audit', 'Activity log'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`relative isolate min-h-10 rounded-lg px-4 text-sm font-medium transition-colors duration-150 cursor-pointer ${
              tab === key
                ? 'text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            {tab === key && (
              <motion.span
                layoutId="admin-tab-pill"
                transition={{ duration: 0.22, ease: ARCHITECT_EASE }}
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-lg bg-[var(--accent-btn)]"
              />
            )}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {actionError && <p role="alert" className="text-[var(--danger)]">{actionError.message}</p>}
      {current.isLoading && <p role="status">Loading…</p>}
      {current.isError && (
        <p role="alert">Couldn’t load this section. <button className="underline" onClick={() => current.refetch()}>Try again</button></p>
      )}
      {tab === 'reviews' && current.isSuccess && (
        <div className="grid gap-4 lg:grid-cols-2">
          {(reviewsQuery.data?.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No pending reviews in queue.</p>
          ) : (
            (reviewsQuery.data?.data ?? []).map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm"
              >
                <div className="max-w-2xl space-y-1">
                  <p className="text-sm font-semibold">
                    {r.displayName} · {r.rating}/5 ({r.aspect})
                  </p>
                  <p className="text-sm text-[var(--text-secondary)]">{r.content}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => moderateMutation.mutate({ id: r.id, decision: 'APPROVED' })}
                    className="min-h-10 rounded-lg bg-[var(--accent-btn)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-btn-hover)] cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => moderateMutation.mutate({ id: r.id, decision: 'REJECTED' })}
                    className="min-h-10 rounded-lg bg-[var(--danger-solid)] px-4 text-xs font-medium text-white hover:bg-[var(--danger-solid-hover)] cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'properties' && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]">
              <tr>
                <th className="p-3.5">Title</th>
                <th className="p-3.5">Neighborhood</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Version</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(propsQuery.data?.data ?? []).map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5 font-medium">{p.title}</td>
                  <td className="p-3.5">{p.neighborhood}</td>
                  <td className="p-3.5">{p.status}</td>
                  <td className="p-3.5 tabular-nums">v{p.version}</td>
                  <td className="p-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        toggleStatusMutation.mutate({
                          id: p.id,
                          status: p.status === 'AVAILABLE' ? 'DRAFT' : 'AVAILABLE',
                        })
                      }
                      className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-muted)] cursor-pointer"
                    >
                      {p.status === 'AVAILABLE' ? 'Unpublish (Draft)' : 'Publish Available'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'index' && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => retryJobsMutation.mutate()}
            className="min-h-10 rounded-lg bg-[var(--accent-btn)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-btn-hover)] cursor-pointer"
          >
            Retry pending and failed jobs
          </button>
          <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]">
                <tr>
                  <th className="p-3.5">Property ID</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Attempts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {(jobsQuery.data?.data ?? []).map((j) => (
                  <tr key={j.id}>
                    <td className="p-3.5 font-mono text-xs">{j.propertyId}</td>
                    <td className="p-3.5">{j.action}</td>
                    <td className="p-3.5">{j.status}</td>
                    <td className="p-3.5 tabular-nums">{j.attempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
          <div className="grid grid-cols-[1.2fr_1.4fr_0.8fr_0.8fr] gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
            <span>Time</span>
            <span>Action</span>
            <span>Target</span>
            <span className="text-right">Outcome</span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {(auditQuery.data?.data ?? []).map((a) => {
              const isOpen = openAuditId === a.id;
              return (
                <div key={a.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenAuditId(isOpen ? null : a.id)}
                    className="grid w-full grid-cols-[1.2fr_1.4fr_0.8fr_0.8fr] items-center gap-3 px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-[var(--bg-canvas)] cursor-pointer"
                  >
                    <span className="text-xs tabular-nums text-[var(--text-secondary)]">
                      {new Date(a.createdAt).toLocaleString()}
                    </span>
                    <span className="truncate font-medium text-[var(--text-primary)]">{a.action}</span>
                    <span className="truncate text-xs text-[var(--text-secondary)]">{a.targetType}</span>
                    <span className="text-right font-mono text-xs">{a.outcome}</span>
                  </button>
                  <div className="rw-ticket-panel" data-open={isOpen ? 'true' : 'false'}>
                    <div className="rw-ticket-inner">
                      <div className="mx-4 rw-ticket-perforation" aria-hidden="true" />
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-canvas)]/70 px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">
                        <span>Request ID: {a.requestId}</span>
                        <span>Entry ID: {a.id}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
