import React, { useEffect, useState } from 'react';
import {
  Check,
  HelpCircle,
  Info,
  MessageSquareHeart,
  Power,
  Send,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  appendLocalFeedbackReceipt,
  loadLocalFeedbackReceipts,
  type StoredFeedbackReceipt,
} from '../lib/appPreferences';
import type { AppInfoModalType, AppPage, FeedbackCategory, UserProfile } from '../types';
import { NexoraLogoMark } from './NexoraBrand';

interface AppInfoModalsProps {
  activeModal: AppInfoModalType | null;
  user: UserProfile | null;
  activePage: AppPage;
  onClose: () => void;
  onOpenAssistant: () => void;
  onConfirmExit: () => void;
}

const FEEDBACK_CATEGORIES: Array<{ id: FeedbackCategory; label: string }> = [
  { id: 'bug', label: 'Bug Report' },
  { id: 'feature', label: 'Feature Idea' },
  { id: 'improvement', label: 'Improvement' },
  { id: 'general', label: 'General' },
];

export const AppInfoModals: React.FC<AppInfoModalsProps> = ({
  activeModal,
  user,
  activePage,
  onClose,
  onOpenAssistant,
  onConfirmExit,
}) => {
  const { t } = useLanguage();
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [receipts, setReceipts] = useState<StoredFeedbackReceipt[]>([]);

  useEffect(() => {
    if (activeModal === 'feedback') {
      setReceipts(loadLocalFeedbackReceipts());
      setSubmitSuccess('');
      setSubmitError('');
    }
  }, [activeModal]);

  useEffect(() => {
    if (!activeModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [activeModal, onClose]);

  if (!activeModal) return null;

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 4) {
      setSubmitError('Please write at least a few words of feedback.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    setSubmitSuccess('');

    let savedOnServer = false;
    let receiptId = `local_${Date.now()}`;
    let createdAt = new Date().toISOString();

    try {
      const resp = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          rating,
          message: trimmed,
          userEmail: user?.email || '',
          userName: user?.fullName || '',
          appPage: activePage,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { id?: string; createdAt?: string };
        savedOnServer = true;
        if (data.id) receiptId = data.id;
        if (data.createdAt) createdAt = data.createdAt;
      }
    } catch {
      // Save local receipt gracefully if offline
    }

    const updated = appendLocalFeedbackReceipt({
      id: receiptId,
      category,
      rating,
      message: trimmed,
      createdAt,
      savedOnServer,
    });
    setReceipts(updated);
    setMessage('');
    setSubmitting(false);
    setSubmitSuccess(
      savedOnServer
        ? 'Thank you! Your feedback has been submitted.'
        : 'Saved locally. Your feedback is recorded on this device.'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            {activeModal === 'help' && (
              <>
                <HelpCircle className="h-5 w-5 text-[var(--nx-emerald)]" />
                <h2 className="text-base font-bold text-[var(--nx-text)]">Help</h2>
              </>
            )}
            {activeModal === 'about' && (
              <>
                <Info className="h-5 w-5 text-[var(--nx-emerald)]" />
                <h2 className="text-base font-bold text-[var(--nx-text)]">About Nexora</h2>
              </>
            )}
            {activeModal === 'feedback' && (
              <>
                <MessageSquareHeart className="h-5 w-5 text-[var(--nx-emerald)]" />
                <h2 className="text-base font-bold text-[var(--nx-text)]">Feedback</h2>
              </>
            )}
            {activeModal === 'exit' && (
              <>
                <Power className="h-5 w-5 text-[var(--nx-error)]" />
                <h2 className="text-base font-bold text-[var(--nx-text)]">Exit App</h2>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text-secondary)] hover:border-[var(--nx-emerald)] hover:text-[var(--nx-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] overflow-y-auto p-5 sm:p-6">
          {/* HELP — Only how to use the app + common issues + Nexora AI */}
          {activeModal === 'help' && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[var(--nx-text-secondary)]">
                Quick guide to using Nexora fin-calculator and solving common issues.
              </p>

              <div className="space-y-2.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4 text-xs leading-relaxed">
                <p className="font-bold text-[var(--nx-text)]">How to use the app</p>
                <p className="text-[var(--nx-text-secondary)]">
                  <strong className="text-[var(--nx-text)]">1. Money Calculated:</strong> Enter your income and expenses (or open Budget, Savings, Loan, Compound Interest, and Net Worth calculators) to see exact balances and progress.
                </p>
                <p className="text-[var(--nx-text-secondary)]">
                  <strong className="text-[var(--nx-text)]">2. Shopping Calculator:</strong> Use the Grocery &amp; Essentials Finder to compare item prices, build your shopping list, and see live totals automatically.
                </p>
                <p className="text-[var(--nx-text-secondary)]">
                  <strong className="text-[var(--nx-text)]">3. Investment Calculator:</strong> Enter your available budget, horizon, and risk comfort to inspect educational allocations across Safe, Medium, and High Risk options.
                </p>
              </div>

              <div className="space-y-2.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4 text-xs leading-relaxed">
                <p className="font-bold text-[var(--nx-text)]">Common problems &amp; quick fixes</p>
                <p className="text-[var(--nx-text-secondary)]">
                  <strong className="text-[var(--nx-text)]">Currency or country looks wrong?</strong> Open your Profile and update your saved country or currency.
                </p>
                <p className="text-[var(--nx-text-secondary)]">
                  <strong className="text-[var(--nx-text)]">Page looks stale or slow?</strong> Open Settings &rarr; Backup Storage and clear the local cache.
                </p>
                <p className="text-[var(--nx-text-secondary)]">
                  <strong className="text-[var(--nx-text)]">Can&apos;t sign in or forgot password?</strong> Use &ldquo;Forgot password?&rdquo; on the sign-in screen or Settings &rarr; Security.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAssistant();
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--nx-emerald)] px-4 text-sm font-bold text-[#051810] transition-colors hover:bg-[var(--nx-emerald-hover)]"
              >
                <Sparkles className="h-4 w-4" />
                Ask Nexora AI for Help
              </button>
            </div>
          )}

          {/* ABOUT — Only platform summary & knowledge */}
          {activeModal === 'about' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <NexoraLogoMark size={44} />
                <div>
                  <h3 className="text-base font-bold text-[var(--nx-text)]">Nexora fin-calculator</h3>
                  <p className="text-xs font-medium text-[var(--nx-emerald)]">
                    Smarter money. Better decisions.
                  </p>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[var(--nx-text-secondary)]">
                Nexora fin-calculator is a unified personal finance platform built to help everyday people calculate accurately, compare everyday shopping costs thoughtfully, and explore investment options responsibly.
              </p>

              <div className="space-y-2.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4 text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                <p>
                  <strong className="text-[var(--nx-text)]">Money Calculated:</strong> Transparent math for income, expenses, budgets, savings goals, compound interest, loans, and net worth.
                </p>
                <p>
                  <strong className="text-[var(--nx-text)]">Shopping Calculator:</strong> Everyday grocery and essentials price comparison with automatic shopping list totals.
                </p>
                <p>
                  <strong className="text-[var(--nx-text)]">Investment Calculator:</strong> Educational allocation planning across Safe, Medium, and High Risk categories tailored to your currency and horizon.
                </p>
                <p>
                  <strong className="text-[var(--nx-text)]">Global &amp; Accessible:</strong> Supports 15 languages, right-to-left scripts, local currencies, and full Dark &amp; Light themes.
                </p>
              </div>

              <p className="text-xs leading-relaxed text-[var(--nx-text-muted)]">
                All calculations are accurate estimates based on your entered numbers. Investment insights are educational only and do not replace professional financial, tax, or legal advice.
              </p>
            </div>
          )}

          {/* FEEDBACK — Category, rating, message + server & local receipt */}
          {activeModal === 'feedback' && (
            <form onSubmit={handleSubmitFeedback} className="space-y-4">
              <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                Tell us what is working well, report a bug, or suggest an improvement for Nexora fin-calculator.
              </p>

              {submitError && (
                <div role="alert" className="rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-error)]">
                  {submitError}
                </div>
              )}
              {submitSuccess && (
                <div role="status" className="flex items-center gap-2 rounded-lg border border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-text)]">
                  <Check className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                  <span>{submitSuccess}</span>
                </div>
              )}

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]">
                  Feedback type
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {FEEDBACK_CATEGORIES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id)}
                      className={`min-h-[36px] rounded-lg border px-2 text-xs font-semibold transition-colors ${
                        category === item.id
                          ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text-secondary)] hover:border-[var(--nx-emerald)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]">
                  Experience rating
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} out of 5 stars`}
                      onClick={() => setRating(star)}
                      className="rounded-lg p-1.5 transition-transform hover:scale-110"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          star <= rating
                            ? 'fill-[#FBBF24] text-[#FBBF24]'
                            : 'text-[var(--nx-text-muted)]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="nx-feedback-message"
                  className="mb-1.5 block text-xs font-semibold text-[var(--nx-text)]"
                >
                  Your message
                </label>
                <textarea
                  id="nx-feedback-message"
                  rows={4}
                  maxLength={1500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your feedback, issue, or suggestion…"
                  className="w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 py-2.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--nx-emerald)] px-4 text-sm font-bold text-[#051810] transition-colors hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Sending…' : 'Submit Feedback'}
              </button>

              {receipts.length > 0 && (
                <div className="space-y-2 border-t border-[var(--nx-border-subtle)] pt-3">
                  <p className="text-[11px] font-semibold text-[var(--nx-text-muted)]">
                    Recent submissions
                  </p>
                  {receipts.slice(0, 2).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold capitalize text-[var(--nx-text)]">
                          {r.category} · {'★'.repeat(r.rating)}
                        </span>
                        <span className="text-[10px] text-[var(--nx-text-muted)]">
                          {new Date(r.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[var(--nx-text-secondary)]">
                        {r.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}

          {/* EXIT — Only exits the app (never signs out the user) */}
          {activeModal === 'exit' && (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nx-error-soft)] text-[var(--nx-error)]">
                <Power className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--nx-text)]">
                  Exit Nexora fin-calculator?
                </h3>
                <p className="mt-1.5 text-sm text-[var(--nx-text-secondary)]">
                  This closes the app view. Your account will stay signed in.
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] flex-1 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-sm font-semibold text-[var(--nx-text)] hover:border-[var(--nx-emerald)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onConfirmExit();
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-[var(--nx-error)] text-sm font-bold text-white transition-opacity hover:opacity-90"
                >
                  Exit App
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
