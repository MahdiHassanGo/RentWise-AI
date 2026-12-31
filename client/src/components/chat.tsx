'use client';

import { useEffect, useRef, useState } from 'react';
import { usePropertyDetail } from '@/hooks/useProperties';
import { motion } from 'framer-motion';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  BedDouble,
  Compass,
  History,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useChat, type RecommendedChatCard } from '@/hooks/useChat';
import { formatBdtFromMinor } from '@/lib/formatting';
import { ChatMarkdown } from './chat-markdown';
import {
  ARCHITECT_EASE,
  CardSlideIn,
} from './motion-primitives';
import { SourceCard } from './source-card';

const SAMPLE_PROMPTS = [
  'Find a 2-bedroom home in Dhanmondi with a lift for under ৳35,000 a month.',
  'Show me furnished homes in Banani with parking.',
  'Find pet-friendly homes in Mirpur below ৳30,000.',
];

const LISTING_PROMPTS = [
  'What will I pay each month, including utilities?',
  'How much do I need to move in?',
  'What do resident reviews say about maintenance?',
];

function RecommendedCardsGrid({ cards }: { cards: RecommendedChatCard[] }) {
  if (cards.length === 0) return null;
  return (
    <div className="grid w-full min-w-0 max-w-3xl gap-3 sm:grid-cols-2">
      {cards.map((card, idx) => (
        <CardSlideIn key={card.propertyId} index={idx}>
          <Link
            href={`/properties/${card.propertyId}`}
            className="group flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 transition-colors duration-150 hover:border-[var(--brand-cerulean)]"
          >
          <img
            src={card.imageUrl}
            alt={card.title}
            className="h-16 w-20 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-medium text-[var(--accent-teal-strong)]">
                {card.neighborhood}
              </p>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--accent-teal-strong)]" strokeWidth={1.65} aria-hidden="true" />
            </div>
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{card.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                {card.bedrooms === 0 ? 'Studio' : `${card.bedrooms} Bed`}
              </span>
              <span>·</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {formatBdtFromMinor(
                  (card.totalMonthlyMajor ?? card.monthlyRentMajor) * 100,
                  card.currency,
                )}
                /mo
              </span>
            </div>
          </div>
        </Link>
        </CardSlideIn>
      ))}
    </div>
  );
}

export function ChatAssistant({ initialPropertyId }: { initialPropertyId?: string }) {
  const { user, loading } = useAuth();
  const [historyOpen, setHistoryOpen] = useState(false);
  const thread = useRef<HTMLDivElement>(null);

  const {
    sessions,
    propertyId,
    activeSessionId,
    setActiveSessionId,
    messages,
    streamingContent,
    streamingSources,
    streamingMeta,
    streamingCards,
    isStreaming,
    statusMessage,
    errorMessage,
    draft,
    setDraft,
    canRetry,
    deleteSession,
    sendMessage,
    retryLast,
    cancelStream,
  } = useChat(initialPropertyId);

  const { data: listing } = usePropertyDetail(propertyId ?? '');
  const lastQuestion = messages.filter(m => m.role === 'USER').at(-1)?.id;
  useEffect(() => {
    const panel = thread.current;
    const questions = panel?.querySelectorAll<HTMLElement>('[data-question]');
    const question = questions?.[questions.length - 1];
    if (panel && question) panel.scrollTop = question.offsetTop - 16;
  }, [lastQuestion]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
        Opening your chats…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
        <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
          <Compass className="h-5 w-5" strokeWidth={1.65} aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-4xl">
          Ask RentWise AI
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          Sign in to ask about monthly costs, move-in fees and resident reviews. Your chats will be saved here.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href={'/login?next=chat' + (initialPropertyId ? '&propertyId=' + encodeURIComponent(initialPropertyId) : '')}
            className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[var(--accent-btn-hover)]"
          >
            Sign in
          </Link>
          <Link
            href="/properties"
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-subtle)] px-5 text-sm font-medium hover:bg-[var(--bg-muted)]"
          >
            Browse listings
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rw-chat min-w-0">
      <aside
        aria-label="Saved conversations"
        className="flex h-fit min-w-0 flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm"
      >
        <button
          type="button"

          disabled={isStreaming}
          onClick={() => { setActiveSessionId(null); setHistoryOpen(false); }}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-btn)] px-4 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New chat</span>
        </button>

        <button type="button" aria-expanded={historyOpen} aria-controls="history"
          onClick={() => setHistoryOpen(!historyOpen)}
          className="inline-flex items-center gap-2 px-3 text-sm lg:hidden">
          <History size={16} aria-hidden /> History
        </button>
        <div id="history" className={`${historyOpen ? 'block' : 'hidden'} max-h-[56vh] space-y-1.5 overflow-y-auto lg:block`}>
          <p className="px-3 py-2 text-sm font-semibold">Recent chats</p>
          {initialPropertyId ? (
            <Link href="/chat" className="block p-3 text-sm underline">Open all conversations</Link>
          ) : sessions.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              No saved conversations yet.
            </p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className={`flex items-center justify-between gap-1 rounded-xl px-3 py-2 text-xs ${
                  activeSessionId === s.id
                    ? 'bg-[var(--bg-teal-soft)] font-semibold text-[var(--accent-teal-strong)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => { setActiveSessionId(s.id); setHistoryOpen(false); }}
                  className="min-h-8 flex-1 truncate text-left cursor-pointer"
                >
                  {s.title}
                </button>
                <button
                  type="button"
                  aria-label={`Delete conversation ${s.title}`}
                  disabled={isStreaming}
                  onClick={() => { if (window.confirm('Delete this conversation?')) void deleteSession(s.id); }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      <section
        aria-label="Conversation panel"
        className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm"
      >
        <div className="rw-chat-head flex flex-wrap items-center justify-between gap-2 text-xs">
          <h1>RentWise <em className="text-[var(--lime)]">Advisor</em></h1>
          {statusMessage && (
            <span role="status" aria-live="polite" className="text-[var(--text-secondary)]">
              {statusMessage}
            </span>
          )}
        </div>

        {propertyId && (
          <div className="flex flex-wrap justify-between gap-2 bg-[var(--bg-teal-soft)] px-5 py-3 text-sm">
            <Link href={'/properties/' + propertyId}>{listing?.data.title ?? 'Selected home'}</Link>
            <Link className="underline" onClick={() => setActiveSessionId(null)} href="/chat">Search all homes</Link>
          </div>
        )}
        <div ref={thread} className="rw-chat-thread relative space-y-5" aria-label="Messages" role="region" tabIndex={0}>
          {messages.length === 0 && !isStreaming && (
            <div className="rw-welcome space-y-4">
              <h2>{initialPropertyId ? 'Questions about this home?' : 'Where would you like to live?'}</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {initialPropertyId ? 'Check the costs and reviews for this listing.' : 'Tell me your neighborhood, monthly budget and must-haves.'}
              </p>
              <div className="grid gap-2.5 sm:grid-cols-1">
                {(initialPropertyId ? LISTING_PROMPTS : SAMPLE_PROMPTS).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-left text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--brand-cerulean)] hover:bg-[var(--bg-teal-soft)] cursor-pointer"
                  >
                    {prompt}<ArrowUpRight size={18} aria-hidden />
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              data-question={msg.role === 'USER' ? true : undefined}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: ARCHITECT_EASE }}
              className={`flex min-w-0 max-w-full flex-col gap-3 ${msg.role === 'USER' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`min-w-0 max-w-full w-fit rounded-xl px-4 py-3.5 text-sm leading-relaxed ${
                  msg.role === 'USER'
                    ? 'bg-[var(--accent-btn)] text-white'
                    : 'rw-answer'
                }`}
              >
                {msg.role === 'USER' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <ChatMarkdown content={msg.content} />
                )}
              </div>

              {msg.role === 'ASSISTANT' && msg.metadata && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {msg.metadata.usedWebFallback && (
                    <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 font-medium text-[var(--text-secondary)]">
                      Includes General Guidance Sources
                    </span>
                  )}
                  {msg.metadata.uncertainty?.map((u, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-[var(--accent-amber-bg)] px-2.5 py-0.5 font-medium text-[var(--accent-amber-ink)]"
                    >
                      {u}
                    </span>
                  ))}
                </div>
              )}

              {msg.metadata?.recommendedCards && msg.metadata.recommendedCards.length > 0 && (
                <RecommendedCardsGrid cards={msg.metadata.recommendedCards} />
              )}

              {msg.citations && msg.citations.length > 0 && (
                <div className="grid w-full max-w-3xl gap-2.5 sm:grid-cols-2">
                  <h3 className="col-span-full text-sm">Sources</h3>
                  {msg.citations.map((c) => (
                    <SourceCard key={`${msg.id}-${c.evidenceId}`} source={c} />
                  ))}
                </div>
              )}
            </motion.div>
          ))}

          {isStreaming && (
            <div className="flex min-w-0 max-w-full flex-col items-start gap-3">
              <div className="min-w-0 max-w-full w-fit rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3.5 text-sm">
                {streamingContent ? (
                  <ChatMarkdown content={streamingContent} />
                ) : (
                  <p className="text-[var(--text-secondary)]">
                    Checking listings and costs…
                  </p>
                )}
              </div>
              {streamingMeta?.usedWebFallback === true && (
                <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  Includes General Guidance Sources
                </span>
              )}
              {streamingCards.length > 0 && <RecommendedCardsGrid cards={streamingCards} />}
              {streamingSources.length > 0 && (
                <div className="grid w-full max-w-3xl gap-2.5 sm:grid-cols-2">
                  {streamingSources.map((c) => (
                    <SourceCard key={`stream-${c.evidenceId}`} source={c} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mx-5 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            {canRetry && (
              <button
                type="button"
                onClick={() => void retryLast()}
                className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(draft);
          }}
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <label htmlFor="chat-composer" className="sr-only">
            Ask RentWise AI about properties or lease decisions
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="rw-focus-line flex-1">
              <textarea
                id="chat-composer"
                rows={2}
                maxLength={2000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void sendMessage(draft);
                  }
                }}
                placeholder="Ask about a home or budget…"
                className="rw-resizing-field w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm"
              />
            </div>
            {isStreaming ? (
              <button
                type="button"
                onClick={cancelStream}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-5 text-sm font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"

                disabled={!draft.trim()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Send</span>
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
