import Link from 'next/link';
import { ExternalLink, FileCheck2, Globe, MessageSquareQuote } from 'lucide-react';
import type { ChatCitation } from '@/hooks/useChat';

export function SourceCard({ source }: { source: ChatCitation }) {
  const isWeb = source.sourceType === 'WEB';
  const Icon = isWeb ? Globe : source.sourceType === 'REVIEW' ? MessageSquareQuote : FileCheck2;

  return (
    <div className="min-w-0 overflow-hidden break-words rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--accent-teal-strong)]">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>[{source.evidenceId}]</span>
        </span>
        <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
          {isWeb ? 'External Guidance' : source.sourceType === 'REVIEW' ? 'Tenant Feedback' : 'Listing Record'}
        </span>
      </div>

      <p className="mt-1.5 font-semibold text-[var(--text-primary)]">{source.title}</p>
      <p className="mt-1 line-clamp-2 leading-relaxed text-[var(--text-secondary)]">{source.snippet}</p>

      <div className="mt-2.5 flex items-center gap-3">
        {source.propertyId && (
          <Link
            href={`/properties/${source.propertyId}`}
            className="font-semibold text-[var(--accent-teal-strong)] hover:underline"
          >
            View Property Breakdown
          </Link>
        )}
        {source.url && source.url.startsWith('https://') && (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent-teal-strong)] hover:underline"
          >
            <span>Reference link</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
