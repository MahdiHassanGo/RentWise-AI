import Link from 'next/link';
import { ExternalLink, FileCheck2, Globe, MessageSquareQuote } from 'lucide-react';
import type { ChatCitation } from '@/hooks/useChat';

export function SourceCard({ source }: { source: ChatCitation }) {
  const isWeb = source.sourceType === 'WEB';
  const Icon = isWeb ? Globe : source.sourceType === 'REVIEW' ? MessageSquareQuote : FileCheck2;

  return (
    <div className="min-w-0 overflow-hidden break-words rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono font-medium text-[var(--accent-teal-strong)]">
          <Icon className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
          <span>[{source.evidenceId}]</span>
        </span>
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
          {isWeb ? 'External Guidance' : source.sourceType === 'REVIEW' ? 'Tenant feedback' : source.isSynthetic ? 'Sample listing' : 'Listing'}
        </span>
      </div>

      <p className="mt-1.5 font-medium text-[var(--text-primary)]">{source.title}</p>
      <p className="mt-1 line-clamp-2 leading-relaxed text-[var(--text-secondary)]">{source.snippet}</p>

      <div className="mt-2 flex items-center gap-3">
        {source.propertyId && (
          <Link
            href={`/properties/${source.propertyId}`}
            className="rw-built-underline font-medium text-[var(--accent-teal-strong)]"
          >
            View Property Breakdown
          </Link>
        )}
        {source.url && source.url.startsWith('https://') && (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rw-built-underline inline-flex items-center gap-1 font-medium text-[var(--accent-teal-strong)]"
          >
            <span>Reference link</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
