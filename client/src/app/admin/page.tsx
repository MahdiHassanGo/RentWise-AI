'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { apiFetch } from '@/lib/api';

export default function AdminPage() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'properties' | 'reviews' | 'index' | 'audit'>('reviews');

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

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[var(--text-secondary)]">Loading...</div>;
  }

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
          <h1 className="text-2xl font-bold">Restricted Admin Console</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Administrator credentials verified with MFA are required to access governance tools.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
          Admin Governance Console
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Publish or pause listings, moderate resident reviews, process vector outbox jobs, and inspect audit trails.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {(
          [
            ['reviews', 'Review Moderation'],
            ['properties', 'Properties'],
            ['index', 'Index Outbox'],
            ['audit', 'Audit Log'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-10 rounded-lg px-4 text-sm font-medium transition-colors duration-150 cursor-pointer ${
              tab === key
                ? 'bg-[var(--accent-btn)] text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'reviews' && (
        <div className="space-y-3">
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
            Process Pending / Failed Index Jobs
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
        <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]">
              <tr>
                <th className="p-3.5">Time</th>
                <th className="p-3.5">Action</th>
                <th className="p-3.5">Target</th>
                <th className="p-3.5">Outcome</th>
                <th className="p-3.5">Request ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(auditQuery.data?.data ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="p-3.5 text-xs tabular-nums">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="p-3.5 font-medium">{a.action}</td>
                  <td className="p-3.5 text-xs">{a.targetType}</td>
                  <td className="p-3.5">{a.outcome}</td>
                  <td className="p-3.5 font-mono text-xs">{a.requestId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
