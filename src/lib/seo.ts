export interface RouteSeoMeta {
  path: string;
  title: string;
  description: string;
  ogType?: string;
}

export const SITE_NAME = 'Nexora fin-calculator';
export const SITE_IMAGE_PATH = '/assets/aistudio/file_00000000d9d49211a720f32832f2906a_08af71e0.png';

export const SEO_ROUTES: Record<'home' | 'deals' | 'calculate' | 'discounts' | 'invest', RouteSeoMeta> = {
  home: {
    path: '/',
    title: 'Nexora fin-calculator — Global Deal Search, Budgeting & Finance Tools',
    description:
      'Compare product prices across countries, track deals within your budget, use six precision finance calculators, and research investments with Nexora fin-calculator.',
    ogType: 'website',
  },
  deals: {
    path: '/deals',
    title: 'Discount & Price Updates News Feed — Nexora fin-calculator',
    description:
      'Follow factual alerts on e-commerce platform discounts, local market offers, and country-specific grocery price changes with Nexora fin-calculator.',
    ogType: 'website',
  },
  discounts: {
    path: '/discounts',
    title: 'News Discount & Price Updates — Nexora fin-calculator',
    description:
      'Track e-commerce discounts, local market offers, and grocery price drops in a clean personal-finance news feed on Nexora fin-calculator.',
    ogType: 'website',
  },
  calculate: {
    path: '/calculate',
    title: 'Financial Calculators & Budgeting Tools — Nexora fin-calculator',
    description:
      'Plan income and expenses, build budgets, project savings, calculate compound interest, estimate loans, and track net worth with Nexora fin-calculator.',
    ogType: 'website',
  },
  invest: {
    path: '/invest',
    title: 'Investment Research & Asset Comparison — Nexora fin-calculator',
    description:
      'Research stocks, ETFs, mutual funds, gold, and crypto with budget-based risk analysis, market context, and educational insights on Nexora fin-calculator.',
    ogType: 'website',
  },
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyDocumentSeo(meta: RouteSeoMeta): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  document.title = meta.title;
  const canonicalUrl = `${window.location.origin}${meta.path}`;
  const imageUrl = `${window.location.origin}${SITE_IMAGE_PATH}`;

  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', 'index, follow');
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', imageUrl);
  upsertMeta('property', 'og:image:alt', meta.title);
  upsertMeta('property', 'og:type', meta.ogType || 'website');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', imageUrl);
  upsertMeta('name', 'twitter:image:alt', meta.title);
  upsertCanonical(canonicalUrl);
}
