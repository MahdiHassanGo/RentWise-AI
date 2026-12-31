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
    contextPropertyIds?: string[];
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
  const propertyId = initialPropertyId ?? messages.find(m => m.metadata?.contextPropertyIds?.length)
    ?.metadata?.contextPropertyIds?.[0];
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

  const busy = useRef(false);
  const revision = useRef(0);

  const chooseSession = (id: string | null) => {
    if (busy.current || (id && activeSessionId === id)) return;
    revision.current++;
    setActiveSessionId(id);
    setMessages([]);
    setDraft('');
    setErrorMessage(null);
    setStatusMessage('');
    setLastFailedPayload(null);
  };

  const loadSessions = useCallback(async () => {
    const version = revision.current;
    const res = await apiFetch<{ data: ChatSessionSummary[] }>('/chat/sessions');
    if (version === revision.current) setSessions(res.data);
  }, []);

  const loadMessages = useCallback(async (sessionId: string) => {
    const version = revision.current;
    const res = await apiFetch<{ data: ChatMessageItem[] }>(
      `/chat/sessions/${sessionId}/messages`,
    );
    if (version === revision.current) setMessages(res.data);
  }, []);

  useEffect(() => {
    if (user) {
      void loadSessions().catch(() => setErrorMessage('Could not load your chat history.'));
    } else {
      setSessions([]);
      setActiveSessionId(null);
      setMessages([]);
      setDraft('');
      setLastFailedPayload(null);
    }
    const invalidate = () => { revision.current++; };
    return () => {
      invalidate();
      abortRef.current?.abort();
    };
  }, [user, loadSessions]);

  useEffect(() => {
    if (user && activeSessionId && !busy.current) {
      void loadMessages(activeSessionId).catch(() => setErrorMessage('Could not open this chat.'));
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

  async function deleteSession(sessionId: string) {
    if (!user || busy.current) return;
    try {
      await apiFetch(`/chat/sessions/${sessionId}`, { method: 'DELETE' });
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      if (activeSessionId === sessionId) chooseSession(null);
    } catch {
      setErrorMessage('Could not delete the conversation. Please try again.');
    }
  }

  const cancelStream = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const executeStream = useCallback(
    async (sessionId: string, text: string, idempotencyKey: string, isRetry: boolean) => {
      setIsStreaming(true);
      setErrorMessage(null);
      setStreamingContent('');
      setStreamingSources([]);
      setStreamingMeta(null);
      setStreamingCards([]);
      setStatusMessage('Checking listings…');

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
            ...(propertyId ? { contextPropertyIds: [propertyId] } : {}),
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
        let complete = false;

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
              complete = true;
            }
          }
        }

        if (!complete) throw new Error('The connection closed before the answer was complete.');
        await loadMessages(sessionId);
        setLastFailedPayload(null);
        setStatusMessage('Response complete.');
        void loadSessions().catch(() => setErrorMessage('Could not refresh your chat history.'));
        setStreamingContent('');
        setStreamingSources([]);
        setStreamingCards([]);
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          setStatusMessage('Stopped.');
          setDraft(text);
          setLastFailedPayload({ sessionId, message: text, idempotencyKey });
          return;
        }
        const msg = err instanceof Error ? err.message : 'Unable to send message';
        setErrorMessage(msg);
        setDraft(text);
        setLastFailedPayload({ sessionId, message: text, idempotencyKey });
        setStatusMessage('Error sending message.');
      } finally {
        busy.current = false;
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [propertyId, loadMessages, loadSessions],
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !user || busy.current) return;
      busy.current = true;
      revision.current++;
      setIsStreaming(true);
      let targetSessionId = activeSessionId;
      if (!targetSessionId) {
        try {
          targetSessionId = await createNewSession(trimmed.slice(0, 60));
        } catch {
          setErrorMessage('Could not start the chat. Please send your question again.');
          setDraft(trimmed);
          busy.current = false;
          setIsStreaming(false);
          return;
        }
      }
      if (!targetSessionId) return;

      const retry = lastFailedPayload?.sessionId === targetSessionId && lastFailedPayload.message === trimmed;
      const idempotencyKey = retry ? lastFailedPayload.idempotencyKey : crypto.randomUUID();
      setDraft('');
      await executeStream(targetSessionId, trimmed, idempotencyKey, retry);
    },
    [user, activeSessionId, createNewSession, executeStream, lastFailedPayload],
  );

  const retryLast = () => lastFailedPayload && sendMessage(lastFailedPayload.message);

  return {
    sessions,
    propertyId,
    activeSessionId,
    setActiveSessionId: chooseSession,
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
    canRetry: lastFailedPayload?.message === draft.trim(),
    deleteSession,
    sendMessage,
    retryLast,
    cancelStream,
  };
}
