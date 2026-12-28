import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  History,
  Loader2,
  MessageSquarePlus,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  clearAgentMemory,
  defaultAgentMemory,
  deleteAgentConversation,
  listAgentConversations,
  loadAgentConversationMessages,
  loadAgentMemory,
  saveAgentMemory,
  sendAgentChatMessage,
  type AgentConversationSummary,
  type AgentMemoryPreferences,
  type AgentMessage,
  type RiskPreference,
} from '../../services/agentService';
import type { UserProfile } from '../../types';
import { NexoraLogoMark } from '../NexoraBrand';
import { AgentMessageContent } from './AgentMessageContent';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode, useLanguage } from '../../i18n';

const TARGET_MARKET_OPTIONS = [
  { code: 'BD', name: 'Bangladesh', currency: 'BDT' },
  { code: 'US', name: 'United States', currency: 'USD' },
  { code: 'IN', name: 'India', currency: 'INR' },
  { code: 'PK', name: 'Pakistan', currency: 'PKR' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP' },
  { code: 'ES', name: 'Spain', currency: 'EUR' },
  { code: 'IT', name: 'Italy', currency: 'EUR' },
  { code: 'FR', name: 'France', currency: 'EUR' },
  { code: 'CN', name: 'China', currency: 'CNY' },
  { code: 'BR', name: 'Brazil', currency: 'BRL' },
  { code: 'JP', name: 'Japan', currency: 'JPY' },
  { code: 'KR', name: 'South Korea', currency: 'KRW' },
];

const STARTER_PROMPTS = [
  {
    label: 'Compound Growth',
    text: 'Calculate compound interest on $2,000 plus $150/month at 7% for 10 years.',
  },
  {
    label: 'Loan Estimate',
    text: 'What is the monthly payment on a $15,000 loan at 8.5% for 4 years?',
  },
  {
    label: 'Find Deals',
    text: 'Find wireless earbuds under $80 with high quality.',
  },
  {
    label: 'Invest Plan',
    text: 'I have $5,000 available and want to invest $3,000 for 5 years with Medium risk.',
  },
];

interface NexoraAIPageProps {
  user: UserProfile | null;
  isFirebaseUser: boolean;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export const NexoraAIPage: React.FC<NexoraAIPageProps> = ({
  user,
  isFirebaseUser,
  onOpenAuth,
}) => {
  const { t, languageInfo, setLanguage, isRtl } = useLanguage();
  const [conversations, setConversations] = useState<AgentConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [memory, setMemory] = useState<AgentMemoryPreferences>(() =>
    defaultAgentMemory(user?.countryCode || 'US', user?.currencyCode || 'USD')
  );
  const [goalsText, setGoalsText] = useState('');
  const [savingMemory, setSavingMemory] = useState(false);
  const [memoryStatus, setMemoryStatus] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const handoffRaw = sessionStorage.getItem('nexora_quick_ai_handoff');
      if (handoffRaw) {
        sessionStorage.removeItem('nexora_quick_ai_handoff');
        const handoff = JSON.parse(handoffRaw) as {
          conversationId?: string;
          messages?: AgentMessage[];
        };
        if (handoff.conversationId) {
          setActiveConvId(handoff.conversationId);
        }
        if (Array.isArray(handoff.messages) && handoff.messages.length > 0) {
          setMessages(handoff.messages);
        }
      }
      const prefill = sessionStorage.getItem('nexora_ai_prefill');
      if (prefill && prefill.trim()) {
        setInput(prefill.trim().slice(0, 1800));
        sessionStorage.removeItem('nexora_ai_prefill');
      }
    } catch {
      // ignore sessionStorage access errors
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!user) return;
    setLoadingHistory(true);
    try {
      const list = await listAgentConversations({
        userId: user.id,
        isFirebaseUser,
      });
      setConversations(list);
    } catch {
      // keep existing state cleanly
    } finally {
      setLoadingHistory(false);
    }
  }, [user, isFirebaseUser]);

  useEffect(() => {
    if (!user) {
      setConversations([]);
      setMessages([]);
      setActiveConvId(undefined);
      return;
    }
    void refreshConversations();
    void loadAgentMemory({
      userId: user.id,
      isFirebaseUser,
      countryCode: user.countryCode || 'US',
      currencyCode: user.currencyCode || 'USD',
    })
      .then((mem) => {
        setMemory(mem);
        setGoalsText(mem.financialGoals.join(', '));
      })
      .catch(() => {
        // default stays active
      });
  }, [user, isFirebaseUser, refreshConversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const handleSelectConversation = async (convId: string) => {
    if (!user) return;
    setDrawerOpen(false);
    setConfirmDeleteId(null);
    setError(null);
    setActiveConvId(convId);
    setLoadingChat(true);
    try {
      const msgs = await loadAgentConversationMessages({
        userId: user.id,
        isFirebaseUser,
        conversationId: convId,
      });
      setMessages(msgs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this conversation.');
    } finally {
      setLoadingChat(false);
    }
  };

  const handleNewChat = () => {
    setActiveConvId(undefined);
    setMessages([]);
    setError(null);
    setConfirmDeleteId(null);
    setDrawerOpen(false);
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!user) return;
    try {
      await deleteAgentConversation({
        userId: user.id,
        isFirebaseUser,
        conversationId: convId,
      });
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        setActiveConvId(undefined);
        setMessages([]);
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const handleSend = async (rawPrompt?: string) => {
    const text = (rawPrompt ?? input).trim();
    if (!text || sending || !user) return;
    if (text.length > 2000) {
      setError('Please shorten your message to 2,000 characters or fewer.');
      return;
    }
    setError(null);
    setInput('');
    const optimisticUser: AgentMessage = {
      id: `pending_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    const priorHistory = messages;
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const result = await sendAgentChatMessage({
        userId: user.id,
        isFirebaseUser,
        conversationId: activeConvId,
        message: text,
        history: priorHistory,
        memory: {
          ...memory,
          language: languageInfo.name,
        },
      });
      setActiveConvId(result.conversationId);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        result.userMessage,
        result.assistantMessage,
      ]);
      void refreshConversations();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setInput(text);
      setError(
        err instanceof Error
          ? err.message
          : 'Nexora AI could not respond right now. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingMemory(true);
    setMemoryStatus(null);
    try {
      const goals = goalsText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
        .slice(0, 5);
      const saved = await saveAgentMemory({
        userId: user.id,
        isFirebaseUser,
        preferences: {
          preferredCountry: memory.preferredCountry,
          preferredCurrency: memory.preferredCurrency,
          language: memory.language,
          riskPreference: memory.riskPreference,
          financialGoals: goals,
        },
      });
      setMemory(saved);
      setGoalsText(saved.financialGoals.join(', '));
      if (saved.language && saved.language.trim()) {
        const nextCode = normalizeLanguageCode(saved.language);
        if (nextCode !== languageInfo.code) {
          setLanguage(nextCode, { syncRemote: false, showToast: true });
        }
      }
      setMemoryStatus(t('ai.memorySaved'));
    } catch (err) {
      setMemoryStatus(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSavingMemory(false);
    }
  };

  const handleResetMemory = async () => {
    if (!user) return;
    setSavingMemory(true);
    setMemoryStatus(null);
    try {
      const reset = await clearAgentMemory({
        userId: user.id,
        isFirebaseUser,
        countryCode: user.countryCode || 'US',
        currencyCode: user.currencyCode || 'USD',
      });
      setMemory(reset);
      setGoalsText('');
      setMemoryStatus('Memory cleared back to defaults.');
    } catch (err) {
      setMemoryStatus(err instanceof Error ? err.message : 'Could not clear preferences.');
    } finally {
      setSavingMemory(false);
    }
  };

  const historyListContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--nx-border)] px-3.5 py-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--nx-text-secondary)]">
          {t('ai.history')}
        </span>
        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex items-center gap-1 rounded-lg bg-[#34E89E]/15 px-2.5 py-1.5 text-xs font-semibold text-[#34E89E] transition-colors hover:bg-[#34E89E]/25"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>{t('ai.newChat')}</span>
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {loadingHistory ? (
          <div className="flex items-center justify-center py-8 text-xs text-[var(--nx-text-muted)]">
            <Loader2 className="me-2 h-4 w-4 animate-spin text-[#34E89E]" />
            {t('common.loading')}
          </div>
        ) : conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-[var(--nx-text-muted)]">
            {t('ai.noConversations')}
          </p>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConvId;
            const confirming = confirmDeleteId === conv.id;
            return (
              <div
                key={conv.id}
                className={`rounded-xl border transition-colors ${
                  isActive
                    ? 'border-[#34E89E]/45 bg-[#34E89E]/10'
                    : 'border-transparent hover:bg-[var(--nx-card)]'
                }`}
              >
                <div className="flex items-center gap-1 p-2">
                  <button
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p
                      className={`truncate text-xs font-semibold ${
                        isActive ? 'text-[#34E89E]' : 'text-[var(--nx-text)]'
                      }`}
                    >
                      {conv.title}
                    </p>
                    {conv.lastMessagePreview && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--nx-text-muted)]">
                        {conv.lastMessagePreview}
                      </p>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={t('ai.deleteConversation')}
                    onClick={() => setConfirmDeleteId(confirming ? null : conv.id)}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--nx-text-muted)] hover:bg-[#FF5C5F]/15 hover:text-[#FF5C5F]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {confirming && (
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--nx-border-subtle)] px-2.5 py-1.5 text-[11px]">
                    <span className="text-[#FF5C5F]">{t('ai.confirmDelete')}?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded px-2 py-0.5 text-[var(--nx-text-secondary)] hover:bg-white/5"
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteConversation(conv.id)}
                        className="rounded bg-[#FF5C5F] px-2 py-0.5 font-semibold text-white"
                      >
                        {t('common.delete')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-[var(--nx-border)] p-3">
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setMemoryOpen(true);
            setMemoryStatus(null);
          }}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs font-semibold text-[var(--nx-text)] transition-colors hover:border-[#34E89E] hover:text-[#34E89E]"
        >
          <Settings2 className="h-4 w-4 text-[#34E89E]" />
          <span>{t('ai.preferences')}</span>
        </button>
      </div>
    </div>
  );

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#34E89E]/12">
          <NexoraLogoMark size={36} />
        </div>
        <h1 className="text-xl font-bold text-[var(--nx-text)]">{t('ai.signInPromptTitle')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--nx-text-secondary)]">
          {t('ai.signInPromptBody')}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="inline-flex min-h-[44px] items-center rounded-full bg-[#34E89E] px-6 text-sm font-bold text-[#041810] transition-colors hover:bg-[#4FF7B2]"
          >
            {t('common.signIn')}
          </button>
          <button
            type="button"
            onClick={() => onOpenAuth('register')}
            className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-6 text-sm font-semibold text-[var(--nx-text)] transition-colors hover:border-[#34E89E]"
          >
            {t('common.createAccount')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[520px] overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] md:h-[calc(100vh-8.5rem)]">
      {/* Desktop Conversation Sidebar */}
      <aside className="hidden w-[256px] shrink-0 border-e border-[var(--nx-border)] bg-[#07100E] lg:block">
        {historyListContent}
      </aside>

      {/* Main Chat Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Chat Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--nx-border)] bg-[var(--nx-card)] px-3.5 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#34E89E]/12">
              <Sparkles className="h-4 w-4 text-[#34E89E]" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-[var(--nx-text)]">{t('ai.title')}</h1>
              <p className="truncate text-[11px] text-[var(--nx-text-secondary)]">
                {t('ai.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewChat}
              aria-label={t('ai.newChat')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 text-xs font-semibold text-[var(--nx-text)] hover:border-[#34E89E] hover:text-[#34E89E] lg:hidden"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('ai.history')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 text-xs font-semibold text-[var(--nx-text)] hover:border-[#34E89E] lg:hidden"
            >
              <History className="h-4 w-4" />
              <span className="hidden sm:inline">{t('ai.history')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMemoryOpen(true);
                setMemoryStatus(null);
              }}
              aria-label={t('ai.preferences')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 text-xs font-semibold text-[var(--nx-text)] hover:border-[#34E89E] hover:text-[#34E89E]"
            >
              <Settings2 className="h-4 w-4" />
              <span className="hidden sm:inline">{t('ai.preferences')}</span>
            </button>
          </div>
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-3.5 py-4 sm:px-5">
          {loadingChat ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--nx-text-secondary)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#34E89E]" />
              Loading conversation…
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-6 text-center sm:py-10">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#34E89E]/12">
                <NexoraLogoMark size={38} />
              </div>
              <h2 className="text-lg font-bold text-[var(--nx-text)]">
                How can I help with your money today?
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--nx-text-secondary)] sm:text-sm">
                Ask for exact calculator math, search real product listings across 12 markets, or explore investment risk and budget plans.
              </p>

              <div className="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void handleSend(item.text)}
                    className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-3 text-left transition-colors hover:border-[#34E89E]/70"
                  >
                    <p className="text-xs font-bold text-[#34E89E]">{item.label}</p>
                    <p className="mt-1 text-xs leading-snug text-[var(--nx-text-secondary)]">
                      {item.text}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[82%] ${
                      msg.role === 'user'
                        ? 'bg-[#34E89E] text-[#041810]'
                        : 'border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text)]'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap break-words text-sm font-medium leading-relaxed">
                        {msg.content}
                      </p>
                    ) : (
                      <AgentMessageContent
                        content={msg.content}
                        cards={msg.cards}
                        sources={msg.sources}
                      />
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-[#34E89E]/30 bg-[#0B1715] px-4 py-3 text-xs font-medium text-[#A6BAB0]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#34E89E]" />
                    <span>Running Nexora AI tools &amp; checking data…</span>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mx-3.5 mb-2 flex items-start gap-2 rounded-xl border border-[#FF5C5F]/40 bg-[#FF5C5F]/10 px-3 py-2 text-xs text-[#FF8C8E] sm:mx-5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              aria-label={t('ui.ai.dismissError')}
              onClick={() => setError(null)}
              className="text-[#FF8C8E] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="shrink-0 border-t border-[var(--nx-border)] bg-[var(--nx-card)] p-3 sm:px-5"
        >
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder={t('ai.placeholder')}
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-[var(--nx-border)] bg-[#050B09] px-3.5 py-2.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[#34E89E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label={t('ai.send')}
              className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-[#34E89E] text-[#041810] transition-colors hover:bg-[#4FF7B2] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
          <p className="mx-auto mt-1.5 max-w-3xl text-center text-[10.5px] text-[var(--nx-text-muted)]">
            {t('investment.disclaimer')}
          </p>
        </form>
      </div>

      {/* Mobile History Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: isRtl ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? '100%' : '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-[82vw] max-w-[300px] flex-col border-e border-[var(--nx-border)] bg-[#07100E]"
            >
              <div className="flex items-center justify-between border-b border-[var(--nx-border)] px-3.5 py-2.5">
                <span className="text-sm font-bold text-[var(--nx-text)]">{t('ai.history')}</span>
                <button
                  type="button"
                  aria-label={t('common.close')}
                  onClick={() => setDrawerOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--nx-text-secondary)] hover:bg-white/5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1">{historyListContent}</div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Memory Preferences Modal */}
      <AnimatePresence>
        {memoryOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMemoryOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            />
            <motion.form
              onSubmit={handleSaveMemory}
              initial={{ y: 32, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              className="relative z-10 w-full max-w-md rounded-t-3xl border border-[var(--nx-border)] bg-[#0D1819] p-5 pb-safe shadow-2xl sm:rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-3">
                <div>
                  <h2 className="text-base font-bold text-[var(--nx-text)]">
                    AI Preferences &amp; Memory
                  </h2>
                  <p className="text-xs text-[var(--nx-text-secondary)]">
                    Control what Nexora AI remembers about your goals.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('ui.ai.closeMemory')}
                  onClick={() => setMemoryOpen(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--nx-text-secondary)] hover:bg-white/5"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--nx-text-secondary)]">
                      Market Country
                    </span>
                    <select
                      value={memory.preferredCountry}
                      onChange={(e) => {
                        const code = e.target.value;
                        const match = TARGET_MARKET_OPTIONS.find((m) => m.code === code);
                        setMemory((prev) => ({
                          ...prev,
                          preferredCountry: code,
                          preferredCurrency: match ? match.currency : prev.preferredCurrency,
                        }));
                      }}
                      className="mt-1 h-10 w-full rounded-xl border border-[var(--nx-border)] bg-[#050B09] px-2.5 text-sm text-[var(--nx-text)] focus:border-[#34E89E] focus:outline-none"
                    >
                      {TARGET_MARKET_OPTIONS.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.name} ({m.code})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--nx-text-secondary)]">
                      {t('common.currency')}
                    </span>
                    <input
                      type="text"
                      maxLength={3}
                      value={memory.preferredCurrency}
                      onChange={(e) =>
                        setMemory((prev) => ({
                          ...prev,
                          preferredCurrency: e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3),
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[var(--nx-border)] bg-[#050B09] px-3 text-sm uppercase text-[var(--nx-text)] focus:border-[#34E89E] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--nx-text-secondary)]">
                      {t('common.language')}
                    </span>
                    <select
                      value={SUPPORTED_LANGUAGES.find((l) => l.code === normalizeLanguageCode(memory.language))?.name || 'English'}
                      onChange={(e) => setMemory((prev) => ({ ...prev, language: e.target.value }))}
                      className="mt-1 h-10 w-full rounded-xl border border-[var(--nx-border)] bg-[#050B09] px-2.5 text-sm text-[var(--nx-text)] focus:border-[#34E89E] focus:outline-none"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.name}>
                          {lang.flag} {lang.nativeName} ({lang.name})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--nx-text-secondary)]">
                      {t('ai.riskPreference')}
                    </span>
                    <select
                      value={memory.riskPreference}
                      onChange={(e) =>
                        setMemory((prev) => ({
                          ...prev,
                          riskPreference: e.target.value as RiskPreference,
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[var(--nx-border)] bg-[#050B09] px-2.5 text-sm text-[var(--nx-text)] focus:border-[#34E89E] focus:outline-none"
                    >
                      <option value="Unspecified">{t('ui.ai.riskUnspecified')}</option>
                      <option value="Safe">{t('ui.ai.riskSafe')}</option>
                      <option value="Medium">{t('ui.ai.riskMedium')}</option>
                      <option value="High Risk">{t('ui.ai.riskHigh')}</option>
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--nx-text-secondary)]">
                    {t('ai.financialGoals')}
                  </span>
                  <input
                    type="text"
                    value={goalsText}
                    onChange={(e) => setGoalsText(e.target.value)}
                    placeholder={t('ui.ai.goalsExample')}
                    className="mt-1 h-10 w-full rounded-xl border border-[var(--nx-border)] bg-[#050B09] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[#34E89E] focus:outline-none"
                  />
                </label>

                {memoryStatus && (
                  <p className="text-xs font-medium text-[#34E89E]">{memoryStatus}</p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={savingMemory}
                  onClick={handleResetMemory}
                  className="inline-flex h-10 items-center rounded-xl border border-[var(--nx-border)] px-3.5 text-xs font-semibold text-[#FF8C8E] hover:bg-[#FF5C5F]/10"
                >
                  {t('ai.clearMemory')}
                </button>
                <button
                  type="submit"
                  disabled={savingMemory}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#34E89E] px-5 text-xs font-bold text-[#041810] hover:bg-[#4FF7B2] disabled:opacity-50"
                >
                  {savingMemory && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{t('ui.ai.savePreferences')}</span>
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
