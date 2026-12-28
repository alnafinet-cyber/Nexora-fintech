import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Clock, Globe, GraduationCap, Loader2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { KNOWLEDGE_ARTICLES, type KnowledgeArticle } from '../data/knowledgeArticles';
import { useLanguage } from '../i18n';
import { translateDynamicTexts } from '../services/translationService';
import type { AppPage } from '../types';

interface LearnViewProps {
  onNavigate: (page: AppPage) => void;
}

const CATEGORIES = [
  { id: 'All', labelKey: 'learn.catAll' },
  { id: 'Budgeting', labelKey: 'learn.catBudgeting' },
  { id: 'Saving', labelKey: 'learn.catSaving' },
  { id: 'Smart Shopping', labelKey: 'learn.catShopping' },
  { id: 'Investing', labelKey: 'learn.catInvesting' },
] as const;

export const LearnView: React.FC<LearnViewProps> = ({ onNavigate }) => {
  const { t, language } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]['id']>('All');
  const [activeArticle, setActiveArticle] = useState<KnowledgeArticle | null>(null);

  const filtered =
    selectedCategory === 'All'
      ? KNOWLEDGE_ARTICLES
      : KNOWLEDGE_ARTICLES.filter((a) => a.category === selectedCategory);

  const categoryLabel = (cat: string) => {
    const match = CATEGORIES.find((c) => c.id === cat);
    return match ? t(match.labelKey) : cat;
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#34E89E]">
            <GraduationCap className="h-4 w-4" />
            <span>{t('learn.eyebrow')}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--nx-text)] sm:text-3xl">
            {t('learn.title')}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--nx-text-secondary)]">
            {t('learn.subtitle')}
          </p>
          {language !== 'en' && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 py-1.5 text-[11px] text-[var(--nx-text-muted)]">
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--nx-emerald)]" />
              <span>{t('learn.sourceContentNote')}</span>
            </p>
          )}
        </div>
      </div>

      {/* Category chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[38px] shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#34E89E] bg-[#34E89E]/15 text-[#34E89E]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text-secondary)] hover:border-[#34E89E]/50 hover:text-[var(--nx-text)]'
              }`}
            >
              {t(cat.labelKey)}
            </button>
          );
        })}
      </div>

      {/* Article grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((article) => (
          <button
            key={article.id}
            type="button"
            onClick={() => setActiveArticle(article)}
            className="group flex overflow-hidden rounded-[20px] border border-[#1E352B] bg-[linear-gradient(145deg,rgba(19,29,34,0.92),rgba(10,16,18,0.96))] text-start transition-colors hover:border-[#34E89E]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34E89E]"
          >
            <div className="relative h-auto w-[124px] shrink-0 overflow-hidden bg-[#0E1816] sm:w-[152px]">
              <img
                src={article.image}
                alt={article.title}
                className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${article.imageCropClass || ''}`}
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-between p-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#34E89E]">
                  {categoryLabel(article.category)}
                </span>
                <h2 className="mt-1 line-clamp-2 text-[15px] font-bold leading-snug text-white">
                  {article.title}
                </h2>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#98A69E]">
                  {article.subtitle}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-[#8FA398]">
                  <Clock className="h-3.5 w-3.5" />
                  {article.readTime}
                </span>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#132E25] text-[#34E89E] transition-colors group-hover:bg-[#34E89E] group-hover:text-[#04150E]">
                  <ArrowRight className="rtl-flip h-4 w-4" />
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>

      <ArticleReaderModal
        article={activeArticle}
        onClose={() => setActiveArticle(null)}
        onAction={(page) => {
          setActiveArticle(null);
          onNavigate(page);
        }}
      />
    </div>
  );
};

const getCategoryLabel = (cat: string, t: (k: string) => string) => {
  const match = CATEGORIES.find((c) => c.id === cat);
  return match ? t(match.labelKey) : cat;
};

interface TranslatedArticleState {
  title: string;
  subtitle: string;
  actionLabel: string;
  sections: Array<{ heading: string; body: string }>;
  badge: string;
  hasFallback: boolean;
}

export const ArticleReaderModal: React.FC<{
  article: KnowledgeArticle | null;
  onClose: () => void;
  onAction: (page: 'calculate' | 'discount' | 'investment') => void;
}> = ({ article, onClose, onAction }) => {
  const { t, language, languageInfo } = useLanguage();
  const [translated, setTranslated] = useState<TranslatedArticleState | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');

  useEffect(() => {
    setTranslated(null);
    setShowTranslated(false);
    setTranslating(false);
    setTranslateError('');
  }, [article?.id, language]);

  const handleToggleTranslate = async () => {
    if (!article || language === 'en') return;
    if (translated) {
      setShowTranslated((prev) => !prev);
      return;
    }
    setTranslating(true);
    setTranslateError('');
    try {
      const payload: string[] = [article.title, article.subtitle, article.actionLabel];
      for (const section of article.sections) {
        payload.push(section.heading, section.body);
      }
      const res = await translateDynamicTexts({
        texts: payload,
        targetLanguage: language,
        sourceLanguage: 'en',
      });
      const items = res.items;
      const sections: Array<{ heading: string; body: string }> = [];
      let cursor = 3;
      for (const originalSection of article.sections) {
        sections.push({
          heading: items[cursor]?.translatedText || originalSection.heading,
          body: items[cursor + 1]?.translatedText || originalSection.body,
        });
        cursor += 2;
      }
      const usedCache = items.every((item) => item.cached);
      const allFallback = items.length > 0 && items.every((item) => item.fallback);
      if (allFallback) {
        setShowTranslated(false);
        setTranslateError(t('ui.learn.apiKeyNeeded'));
        return;
      }

      const badge = res.hasFallback
        ? t('ui.learn.fallbackLabel')
        : usedCache
        ? t('ui.learn.cachedTranslation')
        : t('ui.learn.liveTranslation');

      setTranslated({
        title: items[0]?.translatedText || article.title,
        subtitle: items[1]?.translatedText || article.subtitle,
        actionLabel: items[2]?.translatedText || article.actionLabel,
        sections,
        badge,
        hasFallback: res.hasFallback,
      });
      setShowTranslated(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isAuthError =
        msg.includes('sign in') ||
        msg.includes('authentication') ||
        msg.includes('unauthorized') ||
        msg.includes('session');
      setTranslateError(
        isAuthError ? t('ui.learn.signInToTranslate') : t('errors.serverUnavailable')
      );
    } finally {
      setTranslating(false);
    }
  };

  const displayTitle = showTranslated && translated ? translated.title : article?.title || '';
  const displaySubtitle = showTranslated && translated ? translated.subtitle : article?.subtitle || '';
  const displaySections =
    showTranslated && translated ? translated.sections : article?.sections || [];
  const displayActionLabel =
    showTranslated && translated ? translated.actionLabel : article?.actionLabel || '';

  return (
    <AnimatePresence>
      {article && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nexora-article-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            aria-hidden="true"
          />
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[#1E352B] bg-[#0B1412] shadow-2xl sm:rounded-3xl"
          >
            <div className="relative h-44 shrink-0 overflow-hidden bg-[#08100E]">
              <img
                src={article.image}
                alt={article.title}
                className={`h-full w-full object-cover ${article.imageCropClass || ''}`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1412] via-[#0B1412]/35 to-transparent" />
              <button
                type="button"
                aria-label={t('learn.closeArticle')}
                onClick={onClose}
                className="absolute end-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-sm transition-colors hover:border-[#34E89E] hover:text-[#34E89E]"
              >
                <X className="h-5 w-5" />
              </button>
              <div className="absolute bottom-3 start-5 end-5">
                <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#34E89E]">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>{getCategoryLabel(article.category, t)}</span>
                  <span className="text-[#8FA398]">• {article.readTime}</span>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {language !== 'en' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E352F] bg-[#0D1819] px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#D0DDD6]">
                      {showTranslated && translated
                        ? `${translated.badge} • ${languageInfo.nativeName}`
                        : t('ui.learn.translateTo', { language: languageInfo.nativeName })}
                    </p>
                    {translateError && (
                      <p className="mt-0.5 text-[10px] text-amber-300">{translateError}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleTranslate()}
                    disabled={translating}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#34E89E]/40 bg-[#132E25] px-2.5 py-1.5 text-[11px] font-semibold text-[#34E89E] transition-colors hover:bg-[#34E89E] hover:text-[#04150E] disabled:opacity-60"
                  >
                    {translating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {translating
                        ? t('common.loading')
                        : showTranslated
                        ? t('ui.learn.original')
                        : t('ui.learn.translateBtn')}
                    </span>
                  </button>
                </div>
              )}

              <h2
                id="nexora-article-title"
                className="text-xl font-bold leading-snug text-white"
              >
                {displayTitle}
              </h2>
              <p className="text-sm leading-relaxed text-[#A3B5AB]">{displaySubtitle}</p>
              <div className="space-y-4 pt-1">
                {displaySections.map((section, idx) => (
                  <div
                    key={`${article.id}-${idx}`}
                    className="rounded-2xl border border-[#1B2F27] bg-[#0F1B18] p-4"
                  >
                    <h3 className="text-sm font-bold text-[#34E89E]">{section.heading}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#D0DDD6]">
                      {section.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="shrink-0 border-t border-[#1B2F27] bg-[#0B1412] p-4 pb-safe">
              <button
                type="button"
                onClick={() => onAction(article.actionPage)}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#34E89E] px-5 text-sm font-bold text-[#041810] transition-colors hover:bg-[#29D48E]"
              >
                <span>{displayActionLabel}</span>
                <ArrowRight className="rtl-flip h-4 w-4" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
