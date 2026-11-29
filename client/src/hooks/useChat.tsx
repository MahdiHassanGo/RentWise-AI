'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ensureCsrfToken } from '@/lib/api';
import { getApiBaseUrl } from '@/lib/api-url';
import { useAuth } from './useAuth';

export interface ChatCitation {
  evidenceId: string;
  sourceType: 'PROPERTY' | 'REVIEW' | 'WEB';
  propertyId?: string;
  title: string;
  url?: string;
  snippet: string;
  isSynthetic?: boolean;
}

export interface RecommendedChatCard {
  propertyId: string;
  slug: string;
  title: string;
  neighborhood: string;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  currency: string;
  monthlyRentMajor: number;
  totalMonthlyMajor: number | null;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  imageUrl: string;
}

export interface ChatMessageItem {
  id: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM';
  content: string;
  citations?: ChatCitation[];
  metadata?: {
    usedWebFallback?: boolean;
    uncertainty?: string[];
    noMatch?: boolean;
    aiMode?: string;
    modelVariant?: string;
    recommendedPropertyIds?: string[];
    recommendedCards?: RecommendedChatCard[];
  };
  status: 'COMPLETED' | 'FAILED' | 'CANCELLED';
  createdAt: string;
}

export interface ChatSessionSummary {
  id: string;
  title: string;
  updatedAt: string;
  expiresAt: string;
}

export function useChat(initialPropertyId?: string) {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingSources, setStreamingSources] = useState<ChatCitation[]>([]);
  const [streamingMeta, setStreamingMeta] = useState<Record<string, unknown> | null>(null);
  const [streamingCards, setStreamingCards] = useState<RecommendedChatCard[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [lastFailedPayload, setLastFailedPayload] = useState<{
    sessionId: string;
    message: string;
    idempotencyKey: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const loadSessions = useCallback(async () => {
    if (!user) return;
    const res = await apiFetch<{ data: ChatSessionSummary[] }>('/chat/sessions');
    setSessions(res.data);
    if (!activeSessionId && res.data.length > 0 && res.data[0]) {
      setActiveSessionId(res.data[0].id);
    }
  }, [user, activeSessionId]);

  const loadMessages = useCallback(
    async (sessionId: string) => {
      if (!user) return;
      const res = await apiFetch<{ data: ChatMessageItem[] }>(
        `/chat/sessions/${sessionId}/messages`,
      );
      setMessages(res.data);
    },
    [user],
  );

  useEffect(() => {
    if (user) {
      void loadSessions();
    } else {
      setSessions([]);
      setActiveSessionId(null);
      setMessages([]);
    }
  }, [user, loadSessions]);

  useEffect(() => {
    if (user && activeSessionId) {
      void loadMessages(activeSessionId);
    }
  }, [user, activeSessionId, loadMessages]);

  const createNewSession = useCallback(
    async (title = 'Rental decision chat'): Promise<string | null> => {
      if (!user) return null;
      const res = await apiFetch<{ data: ChatSessionSummary }>('/chat/sessions', {
        method: 'POST',
        body: { title },
      });
      setSessions((prev) => [res.data, ...prev]);
      setActiveSessionId(res.data.id);
      setMessages([]);
      setErrorMessage(null);
      return res.data.id;
    },
    [user],
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (!user) return;
      await apiFetch(`/chat/sessions/${sessionId}`, { method: 'DELETE' });
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== sessionId);
        if (activeSessionId === sessionId) {
          setActiveSessionId(next[0]?.id ?? null);
          setMessages([]);
        }
        return next;
      });
    },
    [user, activeSessionId],
  );

  const cancelStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setStatusMessage('Response generation cancelled.');
  }, []);

  const executeStream = useCallback(
    async (sessionId: string, text: string, idempotencyKey: string, isRetry: boolean) => {
      setIsStreaming(true);
      setErrorMessage(null);
      setStreamingContent('');
      setStreamingSources([]);
      setStreamingMeta(null);
      setStreamingCards([]);
      setStatusMessage('Analyzing verified property records and preparing grounded response...');

      if (!isRetry) {
        setMessages((prev) => [
          ...prev,
          {
            id: `temp-${idempotencyKey}`,
            role: 'USER',
            content: text,
            status: 'COMPLETED',
            createdAt: new Date().toISOString(),
          },
        ]);
      }

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const csrf = await ensureCsrfToken();
        const res = await fetch(`${getApiBaseUrl()}/chat/sessions/${sessionId}/messages`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            message: text,
            ...(initialPropertyId ? { contextPropertyIds: [initialPropertyId] } : {}),
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          throw new Error(errJson.error?.message ?? `Chat request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let lastIndex = -1;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventName = 'message';
            let dataRaw = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataRaw += line.slice(5).trim();
              }
            }
            if (!dataRaw) continue;
            const parsed = JSON.parse(dataRaw) as {
              index?: number;
              payload?: Record<string, unknown>;
            };
            if (typeof parsed.index === 'number') {
              if (parsed.index <= lastIndex) continue;
              lastIndex = parsed.index;
            }
            const payload = parsed.payload ?? {};

            if (eventName === 'meta') {
              setStreamingMeta(payload);
              if (Array.isArray(payload.recommendedCards)) {
                setStreamingCards(payload.recommendedCards as RecommendedChatCard[]);
              }
            } else if (eventName === 'sources') {
              const sources = Array.isArray(payload.sources)
                ? (payload.sources as ChatCitation[])
                : [];
              setStreamingSources(sources);
            } else if (eventName === 'text') {
              const chunk = typeof payload.chunk === 'string' ? payload.chunk : '';
              setStreamingContent((prev) => prev + chunk);
            } else if (eventName === 'error') {
              const msg =
                typeof payload.message === 'string'
                  ? payload.message
                  : 'Assistant failed to complete response';
              throw new Error(msg);
            } else if (eventName === 'done') {
              setStatusMessage('Response complete.');
            }
          }
        }

        setLastFailedPayload(null);
        await loadMessages(sessionId);
        await loadSessions();
        setStreamingContent('');
        setStreamingSources([]);
        setStreamingCards([]);
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          setStatusMessage('Cancelled.');
          return;
        }
        const msg = err instanceof Error ? err.message : 'Unable to send message';
        setErrorMessage(msg);
        setDraft(text);
        setLastFailedPayload({ sessionId, message: text, idempotencyKey });
        setStatusMessage('Error sending message.');
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [initialPropertyId, loadMessages, loadSessions],
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !user || isStreaming) return;
      let targetSessionId = activeSessionId;
      if (!targetSessionId) {
        targetSessionId = await createNewSession(trimmed.slice(0, 60));
      }
      if (!targetSessionId) return;

      const idempotencyKey = crypto.randomUUID();
      setDraft('');
      await executeStream(targetSessionId, trimmed, idempotencyKey, false);
    },
    [user, isStreaming, activeSessionId, createNewSession, executeStream],
  );

  const retryLast = useCallback(async () => {
    if (!lastFailedPayload || isStreaming) return;
    setDraft('');
    await executeStream(
      lastFailedPayload.sessionId,
      lastFailedPayload.message,
      lastFailedPayload.idempotencyKey,
      true,
    );
  }, [lastFailedPayload, isStreaming, executeStream]);

  return {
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
    canRetry: Boolean(lastFailedPayload),
    createNewSession,
    deleteSession,
    sendMessage,
    retryLast,
    cancelStream,
  };
}
