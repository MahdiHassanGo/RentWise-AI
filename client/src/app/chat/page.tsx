'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { ChatAssistant } from '@/components/chat';

function ChatPageContent() {
  const sp = useSearchParams();
  const propertyId = sp.get('propertyId') ?? undefined;
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6">
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <h1 className="font-display text-3xl font-normal text-[var(--text-primary)] sm:text-4xl">
          RentWise AI Advisor
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Ask about neighborhoods, monthly costs, or resident reviews.
        </p>
      </div>
      <ChatAssistant initialPropertyId={propertyId} />
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-secondary)]">
          Loading AI Advisor...
        </div>
      }
    >
      <ChatPageContent />
    </Suspense>
  );
}
