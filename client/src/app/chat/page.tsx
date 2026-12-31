'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { ChatAssistant } from '@/components/chat';

function ChatPageContent() {
  const sp = useSearchParams();
  const propertyId = sp.get('propertyId') ?? undefined;
  return (
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-7">
      <ChatAssistant key={propertyId ?? 'all'} initialPropertyId={propertyId} />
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
