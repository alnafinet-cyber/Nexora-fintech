import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Maximize2,
  Move,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { sendAgentChatMessage, type AgentMessage } from '../../services/agentService';
import { isAbortOrCancelError } from '../../lib/api';
import { computeQuickCompoundCardAsync } from '../../lib/quickCalc';
import type { UserProfile } from '../../types';
import { AgentMessageContent } from './AgentMessageContent';
import { useLanguage } from '../../i18n';

const REQUEST_TIMEOUT_MS = 15_000;
const DEBOUNCE_MS = 260;
const MAX_MESSAGE_LENGTH = 2000;
const HANDOFF_STORAGE_KEY = 'nexora_quick_ai_handoff';
const FAB_CORNER_STORAGE_KEY = 'nexora_ai_fab_corner';
const HOLD_DURATION_MS = 2000;
const HOLD_VISUAL_DELAY_MS = 100;
const MOVE_CANCEL_PX = 28;

type FabCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

const VALID_CORNERS: readonly FabCorner[] = [
  'bottom-right',
  'bottom-left',
  'top-right',
  'top-left',
];

function readSavedCorner(): FabCorner {
  if (typeof window === 'undefined') return 'bottom-right';
  try {
    const raw = window.localStorage.getItem(FAB_CORNER_STORAGE_KEY);
    if (raw && (VALID_CORNERS as readonly string[]).includes(raw)) {
      return raw as FabCorner;
    }
  } catch {
    // ignore storage errors
  }
  return 'bottom-right';
}

function saveCorner(corner: FabCorner): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FAB_CORNER_STORAGE_KEY, corner);
  } catch {
    // ignore storage errors
  }
}

function getSafeMargins(viewportWidth: number) {
  const isMobile = viewportWidth < 768;
  return {
    top: isMobile ? 74 : 76,
    bottom: isMobile ? 96 : 24,
    left: isMobile ? 16 : 24,
    right: isMobile ? 16 : 24,
  };
}

function getCornerPosition(
  corner: FabCorner,
  vw: number,
  vh: number,
  bw: number,
  bh: number
): { x: number; y: number } {
  const m = getSafeMargins(vw);
  const rightX = Math.max(m.left, vw - m.right - bw);
  const bottomY = Math.max(m.top, vh - m.bottom - bh);
  return {
    x: corner.endsWith('right') ? rightX : m.left,
    y: corner.startsWith('bottom') ? bottomY : m.top,
  };
}

function detectNearestCorner(
  centerX: number,
  centerY: number,
  vw: number,
  vh: number
): FabCorner {
  const vertical = centerY < vh / 2 ? 'top' : 'bottom';
  const horizontal = centerX < vw / 2 ? 'left' : 'right';
  return `${vertical}-${horizontal}` as FabCorner;
}

interface FloatingNexoraAIProps {
  user: UserProfile | null;
  isFirebaseUser: boolean;
  hiddenOnPage?: boolean;
  onOpenFullPage: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

interface QuickMessageListProps {
  messages: AgentMessage[];
  sending: boolean;
  onCancel: () => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  endRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}

/**
 * Isolated memoized message list so keystrokes in the textarea cause
 * zero re-renders of chat bubbles, markdown blocks, or financial cards.
 */
const QuickMessageList = React.memo<QuickMessageListProps>(
  ({ messages, sending, onCancel, scrollRef, endRef, onScroll }) => {
    const { t } = useLanguage();
    return (
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3"
      >
        {messages.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#A6BAB0]">
            <p className="font-semibold text-[#F5FBF8]">{t('ai.quickEmptyTitle')}</p>
            <p className="mt-1 leading-relaxed">
              {t('ai.quickEmptyExample')}
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-xl px-3 py-2 ${
                  msg.role === 'user'
                    ? 'bg-[#34E89E] text-xs font-medium text-[#041810]'
                    : 'border border-[#1E352F] bg-[#07100E] text-[#F5FBF8]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                ) : (
                  <AgentMessageContent
                    content={msg.content}
                    cards={msg.cards}
                    sources={msg.sources}
                    showCopy={false}
                  />
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#1E352F] bg-[#07100E] px-3 py-2 text-xs text-[#A6BAB0]"
          >
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#34E89E] [animation-delay:-0.25s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#34E89E] [animation-delay:-0.12s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#34E89E]" />
              </span>
              <span>{t('ai.thinking')}</span>
            </span>
            <button
              type="button"
              onClick={onCancel}
              aria-label={t('common.stop')}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-[#1E352F] px-2 text-[10.5px] font-semibold text-[#A6BAB0] transition-colors hover:border-[#FF5C5F]/60 hover:text-[#FF8C8E]"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>{t('common.stop')}</span>
            </button>
          </div>
        )}

        <div ref={endRef} />
      </div>
    );
  }
);
QuickMessageList.displayName = 'QuickMessageList';

interface QuickComposerProps {
  sending: boolean;
  restoredDraft: { text: string; seq: number } | null;
  onSubmit: (text: string) => boolean;
}

/**
 * Owns fast local textarea state so typing never triggers parent/list re-renders.
 * All validation hints are debounced by >=250ms and resize runs in requestAnimationFrame.
 */
const QuickComposer = React.memo<QuickComposerProps>(({ sending, restoredDraft, onSubmit }) => {
  const { t } = useLanguage();
  const [draft, setDraft] = useState('');
  const [debouncedHint, setDebouncedHint] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const resizeRafRef = useRef<number | null>(null);

  const scheduleResize = useCallback(() => {
    if (resizeRafRef.current !== null) cancelAnimationFrame(resizeRafRef.current);
    resizeRafRef.current = requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = '38px';
      const nextHeight = Math.min(96, Math.max(38, el.scrollHeight));
      el.style.height = `${nextHeight}px`;
      resizeRafRef.current = null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (resizeRafRef.current !== null) cancelAnimationFrame(resizeRafRef.current);
    };
  }, []);

  useEffect(() => {
    if (restoredDraft && restoredDraft.text) {
      setDraft(restoredDraft.text);
      scheduleResize();
      textareaRef.current?.focus({ preventScroll: true });
    }
  }, [restoredDraft, scheduleResize]);

  // Debounce live validation / character counter hints by 260ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const len = draft.trim().length;
      if (len >= 1800) {
        setDebouncedHint(t('ai.charactersLeft', { count: MAX_MESSAGE_LENGTH - len }));
      } else {
        setDebouncedHint(null);
      }
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [draft, t]);

  const triggerSubmit = useCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setDebouncedHint(t('ai.maxCharacters', { max: MAX_MESSAGE_LENGTH }));
      return;
    }
    const accepted = onSubmit(trimmed);
    if (accepted) {
      setDraft('');
      setDebouncedHint(null);
      if (resizeRafRef.current !== null) cancelAnimationFrame(resizeRafRef.current);
      resizeRafRef.current = requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) el.style.height = '38px';
        resizeRafRef.current = null;
      });
    }
  }, [draft, sending, onSubmit]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerSubmit();
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(e.target.value);
    scheduleResize();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      triggerSubmit();
    }
  };

  const canSend = draft.trim().length > 0 && !sending;

  return (
    <div className="shrink-0 border-t border-[#1E352F] bg-[#07100E] px-2.5 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
      {debouncedHint && (
        <p className="mb-1 px-1 text-[10.5px] font-medium text-[#A6BAB0]">{debouncedHint}</p>
      )}
      <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          rows={1}
          value={draft}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={t('ai.placeholder')}
          enterKeyHint="send"
          autoComplete="off"
          aria-label={t('ai.placeholder')}
          className="h-[38px] max-h-[96px] min-w-0 flex-1 resize-none overflow-y-auto rounded-lg border border-[#1E352F] bg-[#050B09] px-3 py-2 text-[16px] leading-[1.3] text-[#F5FBF8] placeholder:text-[#7E948A] focus:border-[#34E89E] focus:outline-none sm:text-xs sm:leading-[1.5]"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label={t('ai.send')}
          className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg bg-[#34E89E] text-[#041810] transition-opacity hover:bg-[#52F0B0] disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
});
QuickComposer.displayName = 'QuickComposer';

export const FloatingNexoraAI: React.FC<FloatingNexoraAIProps> = ({
  user,
  isFirebaseUser,
  hiddenOnPage = false,
  onOpenFullPage,
  onOpenAuth,
}) => {
  const { t, languageInfo } = useLanguage();
  const [open, setOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState<{ text: string; seq: number } | null>(null);

  // Draggable 4-corner FAB state (tap opens chat; hold 2s unlocks drag to any corner)
  const [fabCorner, setFabCorner] = useState<FabCorner>(readSavedCorner);
  const [fabPos, setFabPos] = useState<{ x: number; y: number } | null>(null);
  const [holdProgress, setHoldProgress] = useState(0); // 0..1 while pressing & holding
  const [showHoldHint, setShowHoldHint] = useState(false);
  const [isDragUnlocked, setIsDragUnlocked] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [previewCorner, setPreviewCorner] = useState<FabCorner | null>(null);

  // Track mobile virtual keyboard via VisualViewport so input never gets covered or clipped
  const [viewportBox, setViewportBox] = useState<{
    bottomPx: number | null;
    maxHeightPx: number | null;
  }>({ bottomPx: null, maxHeightPx: null });

  const isSubmittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<AgentMessage[]>([]);
  const conversationIdRef = useRef<string | undefined>(undefined);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number | null>(null);
  const stickToBottomRef = useRef(true);
  const mountedRef = useRef(true);

  const fabButtonRef = useRef<HTMLButtonElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdHintTimerRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const holdStartTimeRef = useRef<number>(0);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const grabOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const activePointerIdRef = useRef<number | null>(null);
  const dragUnlockedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const latestPosRef = useRef<{ x: number; y: number } | null>(null);
  const detachWindowListenersRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  const clearHoldTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdHintTimerRef.current !== null) {
      window.clearTimeout(holdHintTimerRef.current);
      holdHintTimerRef.current = null;
    }
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
  }, []);

  const syncFabToCorner = useCallback((corner: FabCorner) => {
    if (typeof window === 'undefined') return;
    const rect = fabButtonRef.current?.getBoundingClientRect();
    const bw = rect?.width && rect.width > 0 ? rect.width : 124;
    const bh = rect?.height && rect.height > 0 ? rect.height : 48;
    const next = getCornerPosition(corner, window.innerWidth, window.innerHeight, bw, bh);
    latestPosRef.current = next;
    setFabPos(next);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearHoldTimers();
      detachWindowListenersRef.current?.();
      detachWindowListenersRef.current = null;
      abortControllerRef.current?.abort();
    };
  }, [clearHoldTimers]);

  // Keep snapped FAB cleanly inside safe viewport bounds on mount, corner change, and resize
  useLayoutEffect(() => {
    if (hiddenOnPage || isDragging) return;
    syncFabToCorner(fabCorner);
  }, [fabCorner, hiddenOnPage, isDragging, syncFabToCorner]);

  useEffect(() => {
    if (typeof window === 'undefined' || hiddenOnPage) return;
    const onResize = () => {
      if (!dragUnlockedRef.current) {
        syncFabToCorner(fabCorner);
      }
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [fabCorner, hiddenOnPage, syncFabToCorner]);

  // Reset conversation state when user signs out
  useEffect(() => {
    if (!user) {
      abortControllerRef.current?.abort();
      isSubmittingRef.current = false;
      setConversationId(undefined);
      setMessages([]);
      setError(null);
      setFailedPrompt(null);
      setSending(false);
      savedScrollTopRef.current = null;
    }
  }, [user]);

  // VisualViewport tracking for Android/iOS soft keyboard stability
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setViewportBox({ bottomPx: null, maxHeightPx: null });
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;

    let rafId: number | null = null;
    const updateViewport = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const isMobile = window.innerWidth < 768;
        if (!isMobile) {
          setViewportBox({ bottomPx: null, maxHeightPx: null });
          return;
        }
        const keyboardHeight = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
        const keyboardOpen = keyboardHeight > 90;
        if (keyboardOpen) {
          const bottomPx = Math.round(keyboardHeight + 8);
          const maxHeightPx = Math.max(220, Math.round(vv.height - 24));
          setViewportBox({ bottomPx, maxHeightPx });
        } else {
          setViewportBox({
            bottomPx: null,
            maxHeightPx: Math.max(300, Math.min(480, Math.round(vv.height - 170))),
          });
        }
      });
    };

    updateViewport();
    vv.addEventListener('resize', updateViewport);
    vv.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', updateViewport);
      vv.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [open]);

  // Restore scroll position smoothly when reopening the drawer
  useLayoutEffect(() => {
    if (!open) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    if (savedScrollTopRef.current !== null) {
      el.scrollTop = savedScrollTopRef.current;
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, [open]);

  // Scroll to bottom only on new messages or sending when user is near the bottom
  useEffect(() => {
    if (!open || !stickToBottomRef.current) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, messages.length, sending]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    savedScrollTopRef.current = el.scrollTop;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 72;
  }, []);

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const dispatchMessage = useCallback(
    (text: string): boolean => {
      if (!user || !text || isSubmittingRef.current) return false;
      isSubmittingRef.current = true;
      setError(null);
      setFailedPrompt(null);

      const pendingUserId = `fp_u_${Date.now()}`;
      const calcMsgId = `fp_c_${Date.now()}`;
      const nowIso = new Date().toISOString();
      const pendingMsg: AgentMessage = {
        id: pendingUserId,
        role: 'user',
        content: text,
        createdAt: nowIso,
      };
      const priorHistory = messagesRef.current;

      stickToBottomRef.current = true;
      setMessages((prev) => [...prev, pendingMsg]);
      setSending(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      // Run math preview and backend request asynchronously without blocking input frames
      void (async () => {
        let localCalcShown = false;

        const calcPromise = computeQuickCompoundCardAsync(text, user.currencyCode || 'USD')
          .then((calc) => {
            if (!calc || !mountedRef.current || controller.signal.aborted) return;
            localCalcShown = true;
            const calcMessage: AgentMessage = {
              id: calcMsgId,
              role: 'assistant',
              content: calc.summary,
              cards: [calc.card],
              createdAt: new Date().toISOString(),
            };
            setMessages((prev) => {
              if (prev.some((m) => m.id === calcMsgId)) return prev;
              return [...prev, calcMessage];
            });
          })
          .catch(() => {
            // non-fatal
          });

        try {
          const result = await sendAgentChatMessage({
            userId: user.id,
            isFirebaseUser,
            conversationId: conversationIdRef.current,
            message: text,
            history: priorHistory,
            memory: {
              preferredCountry: user.countryCode || 'US',
              preferredCurrency: user.currencyCode || 'USD',
              language: languageInfo.name,
              riskPreference: 'Unspecified',
              financialGoals: [],
              updatedAt: new Date().toISOString(),
            },
            signal: controller.signal,
            timeoutMs: REQUEST_TIMEOUT_MS,
          });

          await calcPromise;
          if (!mountedRef.current) return;

          setConversationId(result.conversationId);
          setMessages((prev) => [
            ...prev.filter((m) => m.id !== pendingUserId && m.id !== calcMsgId),
            result.userMessage,
            result.assistantMessage,
          ]);
          setFailedPrompt(null);
        } catch (err) {
          await calcPromise;
          if (!mountedRef.current) return;

          const errMsg =
            err instanceof Error
              ? err.message
              : t('errors.generic');
          const isTimeout = err instanceof Error && err.name === 'TimeoutError';
          const isCancel = isAbortOrCancelError(err);

          if (localCalcShown) {
            setError(
              isCancel
                ? t('ai.timeoutError')
                : isTimeout
                ? t('ai.timeoutError')
                : t('errors.generic')
            );
            setFailedPrompt(text);
          } else {
            setMessages((prev) => prev.filter((m) => m.id !== pendingUserId));
            setRestoredDraft({ text, seq: Date.now() });
            setFailedPrompt(text);
            setError(
              isCancel
                ? t('ai.timeoutError')
                : isTimeout
                ? t('ai.timeoutError')
                : errMsg
            );
          }
        } finally {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          isSubmittingRef.current = false;
          if (mountedRef.current) {
            setSending(false);
          }
        }
      })();

      return true;
    },
    [user, isFirebaseUser, languageInfo.name, t]
  );

  const handleRetry = useCallback(() => {
    if (!failedPrompt || isSubmittingRef.current) return;
    const retryText = failedPrompt;
    setFailedPrompt(null);
    setError(null);
    dispatchMessage(retryText);
  }, [failedPrompt, dispatchMessage]);

  const handleToggleOpen = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setOpen((prev) => {
      if (prev && scrollContainerRef.current) {
        savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
      }
      return !prev;
    });
  }, []);

  const handleFabPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const btn = e.currentTarget;
      const rect = btn.getBoundingClientRect();
      const pointerId = e.pointerId;

      clearHoldTimers();
      detachWindowListenersRef.current?.();

      activePointerIdRef.current = pointerId;
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
      grabOffsetRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
      dragUnlockedRef.current = false;
      suppressClickRef.current = false;
      holdStartTimeRef.current = performance.now();
      setHoldProgress(0);
      setShowHoldHint(false);

      // Update hold progress ring smoothly over 2 seconds
      const tickProgress = () => {
        if (activePointerIdRef.current !== pointerId) return;
        const elapsed = performance.now() - holdStartTimeRef.current;
        if (elapsed >= HOLD_VISUAL_DELAY_MS) {
          const ratio = Math.min(
            1,
            (elapsed - HOLD_VISUAL_DELAY_MS) / (HOLD_DURATION_MS - HOLD_VISUAL_DELAY_MS)
          );
          setHoldProgress(ratio);
        }
        if (elapsed < HOLD_DURATION_MS) {
          holdRafRef.current = window.requestAnimationFrame(tickProgress);
        }
      };
      holdRafRef.current = window.requestAnimationFrame(tickProgress);

      holdHintTimerRef.current = window.setTimeout(() => {
        if (activePointerIdRef.current === pointerId && !dragUnlockedRef.current) {
          setShowHoldHint(true);
        }
      }, 220);

      holdTimerRef.current = window.setTimeout(() => {
        if (activePointerIdRef.current !== pointerId) return;
        dragUnlockedRef.current = true;
        suppressClickRef.current = true;
        setHoldProgress(1);
        setShowHoldHint(true);
        setIsDragUnlocked(true);
        setIsDragging(true);
        setOpen(false);
        const curRect = fabButtonRef.current?.getBoundingClientRect() || rect;
        const startPos = { x: curRect.left, y: curRect.top };
        latestPosRef.current = startPos;
        setFabPos(startPos);
        setPreviewCorner(
          detectNearestCorner(
            curRect.left + curRect.width / 2,
            curRect.top + curRect.height / 2,
            window.innerWidth,
            window.innerHeight
          )
        );
        try {
          navigator.vibrate?.(35);
        } catch {
          // ignore vibration unavailability
        }
      }, HOLD_DURATION_MS);

      // Window-level listeners keep drag smooth everywhere (even outside button bounds / in iframes)
      const onWinPointerMove = (ev: PointerEvent) => {
        if (activePointerIdRef.current !== ev.pointerId) return;

        if (!dragUnlockedRef.current) {
          const start = pointerDownPosRef.current;
          if (start) {
            const dist = Math.hypot(ev.clientX - start.x, ev.clientY - start.y);
            if (dist > MOVE_CANCEL_PX) {
              cleanup();
              setHoldProgress(0);
              setShowHoldHint(false);
            }
          }
          return;
        }

        ev.preventDefault();
        const curRect = fabButtonRef.current?.getBoundingClientRect();
        const bw = curRect?.width && curRect.width > 0 ? curRect.width : rect.width || 124;
        const bh = curRect?.height && curRect.height > 0 ? curRect.height : rect.height || 48;
        const m = getSafeMargins(window.innerWidth);

        const minX = m.left;
        const maxX = Math.max(minX, window.innerWidth - m.right - bw);
        const minY = m.top;
        const maxY = Math.max(minY, window.innerHeight - m.bottom - bh);

        const nextX = Math.max(minX, Math.min(maxX, ev.clientX - grabOffsetRef.current.x));
        const nextY = Math.max(minY, Math.min(maxY, ev.clientY - grabOffsetRef.current.y));

        const next = { x: nextX, y: nextY };
        latestPosRef.current = next;
        setFabPos(next);
        setPreviewCorner(
          detectNearestCorner(nextX + bw / 2, nextY + bh / 2, window.innerWidth, window.innerHeight)
        );
      };

      const onWinTouchMove = (ev: TouchEvent) => {
        // Keep the page from scrolling while actively holding/dragging the AI button
        if (activePointerIdRef.current !== null && ev.cancelable) {
          ev.preventDefault();
        }
      };

      const finish = (ev: PointerEvent) => {
        if (activePointerIdRef.current !== ev.pointerId) return;
        const wasUnlocked = dragUnlockedRef.current;
        cleanup();
        setHoldProgress(0);
        setShowHoldHint(false);
        setIsDragUnlocked(false);
        setIsDragging(false);

        if (wasUnlocked) {
          const curRect = fabButtonRef.current?.getBoundingClientRect();
          const bw = curRect?.width && curRect.width > 0 ? curRect.width : rect.width || 124;
          const bh = curRect?.height && curRect.height > 0 ? curRect.height : rect.height || 48;
          const pos = latestPosRef.current || {
            x: curRect?.left ?? window.innerWidth - bw - 16,
            y: curRect?.top ?? window.innerHeight - bh - 96,
          };
          const nearest = detectNearestCorner(
            pos.x + bw / 2,
            pos.y + bh / 2,
            window.innerWidth,
            window.innerHeight
          );
          setPreviewCorner(null);
          setFabCorner(nearest);
          saveCorner(nearest);
          syncFabToCorner(nearest);
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 350);
        }
      };

      const cleanup = () => {
        clearHoldTimers();
        activePointerIdRef.current = null;
        pointerDownPosRef.current = null;
        dragUnlockedRef.current = false;
        window.removeEventListener('pointermove', onWinPointerMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        window.removeEventListener('touchmove', onWinTouchMove);
        if (detachWindowListenersRef.current === cleanup) {
          detachWindowListenersRef.current = null;
        }
      };

      detachWindowListenersRef.current = cleanup;
      window.addEventListener('pointermove', onWinPointerMove, { passive: false });
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      window.addEventListener('touchmove', onWinTouchMove, { passive: false });
    },
    [clearHoldTimers, syncFabToCorner]
  );

  const handleOpenFull = useCallback(() => {
    if (scrollContainerRef.current) {
      savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
    }
    try {
      if (messagesRef.current.length > 0 || conversationIdRef.current) {
        sessionStorage.setItem(
          HANDOFF_STORAGE_KEY,
          JSON.stringify({
            conversationId: conversationIdRef.current,
            messages: messagesRef.current.slice(-40),
          })
        );
      }
    } catch {
      // ignore storage errors
    }
    setOpen(false);
    onOpenFullPage();
  }, [onOpenFullPage]);

  if (hiddenOnPage) return null;

  const isTopCorner = fabCorner.startsWith('top');
  const isLeftCorner = fabCorner.endsWith('left');
  const hintBelow = isDragging && fabPos ? fabPos.y < 128 : isTopCorner;
  const hintAlignLeft = isDragging && fabPos ? fabPos.x < (typeof window !== 'undefined' ? window.innerWidth / 2 : 200) : isLeftCorner;

  const sheetAnchorClasses = isTopCorner
    ? isLeftCorner
      ? 'top-[132px] left-3 md:top-[132px] md:left-6'
      : 'top-[132px] right-3 md:top-[132px] md:right-6'
    : isLeftCorner
    ? 'bottom-40 left-3 md:bottom-22 md:left-6'
    : 'bottom-40 right-3 md:bottom-22 md:right-6';

  const dynamicSheetStyle: React.CSSProperties | undefined =
    viewportBox.bottomPx !== null || viewportBox.maxHeightPx !== null
      ? {
          ...(viewportBox.bottomPx !== null
            ? { top: 'auto', bottom: `${viewportBox.bottomPx}px` }
            : {}),
          ...(viewportBox.maxHeightPx !== null
            ? {
                height: `${viewportBox.maxHeightPx}px`,
                maxHeight: `${viewportBox.maxHeightPx}px`,
              }
            : {}),
        }
      : undefined;

  // Fallback corner class before first layout measurement
  const fallbackCornerClass =
    fabCorner === 'bottom-right'
      ? 'bottom-24 right-4 md:bottom-6 md:right-6'
      : fabCorner === 'bottom-left'
      ? 'bottom-24 left-4 md:bottom-6 md:left-6'
      : fabCorner === 'top-right'
      ? 'top-[74px] right-4 md:top-[76px] md:right-6'
      : 'top-[74px] left-4 md:top-[76px] md:left-6';

  const fabInlineStyle: React.CSSProperties = fabPos
    ? {
        left: `${fabPos.x}px`,
        top: `${fabPos.y}px`,
        right: 'auto',
        bottom: 'auto',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        transition: isDragging
          ? 'transform 120ms ease, box-shadow 180ms ease'
          : 'left 260ms cubic-bezier(0.22, 1, 0.36, 1), top 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease, box-shadow 180ms ease',
        transform: isDragUnlocked ? 'scale(1.08)' : holdProgress > 0 ? 'scale(0.97)' : undefined,
      }
    : {
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      };

  const progressDeg = Math.round(holdProgress * 360);

  return (
    <>
      {/* Ghost corner snap preview slots while dragging */}
      <AnimatePresence>
        {isDragUnlocked &&
          VALID_CORNERS.map((corner) => {
            const active = previewCorner === corner;
            const slotClass =
              corner === 'top-left'
                ? 'top-[74px] left-4 md:top-[76px] md:left-6'
                : corner === 'top-right'
                ? 'top-[74px] right-4 md:top-[76px] md:right-6'
                : corner === 'bottom-left'
                ? 'bottom-24 left-4 md:bottom-6 md:left-6'
                : 'bottom-24 right-4 md:bottom-6 md:right-6';
            return (
              <motion.div
                key={corner}
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: active ? 1 : 0.45, scale: active ? 1.04 : 0.96 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.16 }}
                className={`pointer-events-none fixed z-30 flex h-12 w-[124px] items-center justify-center rounded-full border-2 border-dashed ${slotClass} ${
                  active
                    ? 'border-[#34E89E] bg-[#34E89E]/15 shadow-[0_0_24px_rgba(52,232,158,0.35)]'
                    : 'border-white/25 bg-[#070E14]/35'
                }`}
              >
                {active && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#67FFD0]">
                    Snap
                  </span>
                )}
              </motion.div>
            );
          })}
      </AnimatePresence>

      {/* Movable floating Nexora AI trigger (tap to chat, hold 2s to move to any corner) */}
      <div
        className={`fixed z-40 select-none ${fabPos ? '' : fallbackCornerClass}`}
        style={fabInlineStyle}
      >
        {/* Subtle hold/drag tooltip */}
        <AnimatePresence>
          {showHoldHint && (
            <motion.div
              initial={{ opacity: 0, y: hintBelow ? -6 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: hintBelow ? -4 : 4 }}
              transition={{ duration: 0.15 }}
              className={`pointer-events-none absolute whitespace-nowrap rounded-full border border-[#34E89E]/45 bg-[#071315]/95 px-2.5 py-1 text-[10.5px] font-semibold text-[#67FFD0] shadow-lg backdrop-blur-md ${
                hintBelow ? 'top-[calc(100%+8px)]' : 'bottom-[calc(100%+8px)]'
              } ${hintAlignLeft ? 'left-0' : 'right-0'}`}
            >
              {isDragUnlocked ? 'Drag to any corner' : 'Keep holding to move…'}
            </motion.div>
          )}
        </AnimatePresence>

        <button
          ref={fabButtonRef}
          type="button"
          draggable={false}
          aria-label={open ? t('common.close') : `${t('nav.aiFull')} (hold 2 seconds to move)`}
          title="Tap to open · Hold 2s to move to any corner"
          onClick={handleToggleOpen}
          onPointerDown={handleFabPointerDown}
          onContextMenu={(e) => e.preventDefault()}
          className={`relative inline-flex h-12 items-center justify-center rounded-full p-[2px] shadow-[0_8px_28px_rgba(0,0,0,0.6),0_0_20px_rgba(52,232,158,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34E89E] ${
            isDragging ? 'cursor-grabbing' : 'cursor-pointer'
          }`}
          style={{
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
            WebkitTouchCallout: 'none',
            WebkitTapHighlightColor: 'transparent',
            background:
              holdProgress > 0 || isDragUnlocked
                ? `conic-gradient(#34E89E ${progressDeg}deg, #22D3EE ${Math.min(
                    360,
                    progressDeg + 20
                  )}deg, rgba(255,255,255,0.14) ${progressDeg}deg)`
                : 'linear-gradient(135deg, rgba(52,232,158,0.7), rgba(34,211,238,0.45))',
          }}
        >
          <span className="inline-flex h-full items-center gap-2 rounded-full bg-[#0D1819]/95 px-4 text-xs font-bold text-[#34E89E] backdrop-blur-md">
            {isDragUnlocked ? (
              <Move className="h-4 w-4 text-[#22D3EE]" />
            ) : open ? (
              <X className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{isDragUnlocked ? 'Moving…' : t('ai.quickTitle')}</span>
          </span>
        </button>
      </div>

      {/* Corner-aware assistant popover sheet */}
      <AnimatePresence>
        {open && (
          <motion.section
            role="dialog"
            aria-label={t('ai.quickSubtitle')}
            initial={{ opacity: 0, y: isTopCorner ? -14 : 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: isTopCorner ? -10 : 14, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            style={dynamicSheetStyle}
            className={`fixed z-40 flex h-[min(460px,calc(100dvh-11.5rem))] w-[min(368px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[#1E352F] bg-[#0D1819] shadow-2xl ${sheetAnchorClasses}`}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#1E352F] bg-[#07100E] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#34E89E]/15 text-[#34E89E]">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#F5FBF8]">{t('ai.quickTitle')}</p>
                  <p className="text-[10px] text-[#A6BAB0]">{t('ai.quickSubtitle')}</p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={t('ai.openFullView')}
                  onClick={handleOpenFull}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1E352F] px-2 text-[11px] font-semibold text-[#A6BAB0] hover:border-[#34E89E] hover:text-[#34E89E]"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>{t('ai.openFullView')}</span>
                </button>
                <button
                  type="button"
                  aria-label={t('common.close')}
                  onClick={handleToggleOpen}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#A6BAB0] hover:bg-white/5 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!user ? (
              <div className="flex flex-1 flex-col items-center justify-center p-5 text-center">
                <p className="text-sm font-bold text-[#F5FBF8]">{t('ai.signInPromptTitle')}</p>
                <p className="mt-1.5 text-xs text-[#A6BAB0]">
                  {t('ai.signInPromptBody')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAuth('login');
                  }}
                  className="mt-4 inline-flex min-h-[38px] items-center rounded-full bg-[#34E89E] px-5 text-xs font-bold text-[#041810]"
                >
                  {t('common.signIn')}
                </button>
              </div>
            ) : (
              <>
                <QuickMessageList
                  messages={messages}
                  sending={sending}
                  onCancel={handleCancel}
                  scrollRef={scrollContainerRef}
                  endRef={endRef}
                  onScroll={handleScroll}
                />

                {error && (
                  <div
                    role="alert"
                    className="mx-2.5 mb-2 flex shrink-0 items-center gap-2 rounded-lg border border-[#FF5C5F]/40 bg-[#FF5C5F]/10 px-2.5 py-1.5 text-[11px] text-[#FF8C8E]"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 flex-1 leading-snug">{error}</span>
                    {failedPrompt && (
                      <button
                        type="button"
                        onClick={handleRetry}
                        disabled={sending}
                        aria-label={t('common.retry')}
                        className="inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-md border border-[#34E89E]/50 bg-[#0D1819] px-2 text-[10.5px] font-semibold text-[#34E89E] transition-colors hover:bg-[#34E89E]/15 disabled:opacity-50"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        <span>{t('common.retry')}</span>
                      </button>
                    )}
                  </div>
                )}

                <QuickComposer
                  sending={sending}
                  restoredDraft={restoredDraft}
                  onSubmit={dispatchMessage}
                />
              </>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
};
