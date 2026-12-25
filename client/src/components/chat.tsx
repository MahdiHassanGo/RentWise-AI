'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  BedDouble,
  Compass,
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
  attachDirectionFillHandlers,
  CardSlideIn,
  SwellingRingDot,
} from './motion-primitives';
import { SourceCard } from './source-card';

const SAMPLE_PROMPTS = [
  'Find 2-bedroom homes in Dhanmondi under BDT 35,000 total monthly cost with a lift.',
  'Calculate estimated monthly and move-in cost for Urban Nest 001.',
  'What clauses should a tenant verify before signing a residential lease agreement?',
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
  const fillHandlers = attachDirectionFillHandlers();
  const {
    sessions,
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
    createNewSession,
    deleteSession,
    sendMessage,
    retryLast,
    cancelStream,
  } = useChat(initialPropertyId);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
        Checking authenticated session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
        <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-teal-soft)] text-[var(--accent-teal-strong)]">
          <Compass className="h-5 w-5" strokeWidth={1.65} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">
          Sign in to access the AI Rental Advisor
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          Persistent conversation history and source-verified property intelligence are linked to your private account. Browse and compare listings openly anytime.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/login"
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
    <div className="grid min-w-0 gap-6 lg:grid-cols-[270px_minmax(0,1fr)]">
      <aside
        aria-label="Saved conversations"
        className="flex h-fit min-w-0 flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm"
      >
        <button
          type="button"
          {...fillHandlers}
          onClick={() => void createNewSession('New rental search')}
          className="rw-dir-fill inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-btn)] px-4 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New conversation</span>
        </button>

        <div className="max-h-[420px] space-y-1.5 overflow-y-auto">
          {sessions.length === 0 ? (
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
                  onClick={() => setActiveSessionId(s.id)}
                  className="min-h-8 flex-1 truncate text-left cursor-pointer"
                >
                  {s.title}
                </button>
                <button
                  type="button"
                  aria-label={`Delete conversation ${s.title}`}
                  onClick={() => void deleteSession(s.id)}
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] px-5 py-3 text-xs">
          <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <SwellingRingDot
              live={isStreaming}
              className={isStreaming ? 'text-[var(--brand-cerulean)]' : 'text-[var(--positive)]'}
            />
            <span>RentWise Advisory Engine · Verified Catalog & Canonical Pricing</span>
          </div>
          {statusMessage && (
            <span role="status" aria-live="polite" className="text-[var(--text-secondary)]">
              {statusMessage}
            </span>
          )}
        </div>

        <div className="min-h-[430px] max-h-[620px] flex-1 space-y-6 overflow-y-auto p-5">
          {messages.length === 0 && !isStreaming && (
            <div className="space-y-4 py-6">
              <p className="text-sm text-[var(--text-secondary)]">
                Ask about eligible Dhaka residences, transparent monthly & move-in cost totals, amenity tradeoffs, or lease diligence checkpoints.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-1">
                {SAMPLE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-left text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--brand-cerulean)] hover:bg-[var(--bg-teal-soft)] cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: ARCHITECT_EASE }}
              className={`flex min-w-0 max-w-full flex-col gap-3 ${msg.role === 'USER' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`min-w-0 max-w-full sm:max-w-3xl rounded-xl px-4 py-3.5 text-sm leading-relaxed ${
                  msg.role === 'USER'
                    ? 'bg-[var(--accent-btn)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                }`}
              >
                {msg.role === 'USER' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <ChatMarkdown content={msg.content} />
                )}
              </div>

              {msg.role === 'ASSISTANT' && msg.metadata && (
                <div className="flex flex-wrap gap-2 text-[11px]">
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
                  {msg.citations.map((c) => (
                    <SourceCard key={`${msg.id}-${c.evidenceId}`} source={c} />
                  ))}
                </div>
              )}
            </motion.div>
          ))}

          {isStreaming && (
            <div className="flex min-w-0 max-w-full flex-col items-start gap-3">
              <div className="min-w-0 max-w-full sm:max-w-3xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3.5 text-sm">
                {streamingContent ? (
                  <ChatMarkdown content={streamingContent} />
                ) : (
                  <p className="text-[var(--text-secondary)]">
                    Checking hard constraints and canonical property records...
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
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(draft);
                  }
                }}
                placeholder="Ask about neighborhood options, total BDT monthly costs, amenities, or tenant reviews..."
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
                {...fillHandlers}
                disabled={!draft.trim()}
                className="rw-dir-fill inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent-btn)] px-5 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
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
