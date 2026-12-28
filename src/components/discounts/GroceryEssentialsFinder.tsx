import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Droplets,
  Egg,
  ExternalLink,
  Globe,
  Home,
  Info,
  Leaf,
  Loader2,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShoppingBasket,
  Sparkles,
  Star,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wheat,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ESSENTIAL_CATEGORIES,
  ESSENTIALS_CATALOG,
  type EssentialCategoryId,
  type EssentialProduct,
} from '../../data/essentialsCatalog';
import {
  getCountryShoppingConfig,
  listSelectableCountries,
} from '../../data/countryRetailers';
import {
  computeShoppingListTotals,
  createSampleHouseholdList,
  getCurrencyDecimals,
  getEstimatedUnitPrice,
  getValueLabel,
  loadShoppingListState,
  recommendEssentials,
  saveShoppingListState,
  type HouseholdProfile,
  type RecommendationPriority,
  type ShoppingListItem,
} from '../../lib/essentialsEngine';
import {
  fetchCountryEssentialsCatalog,
  researchProductAvailabilityAndPrice,
  type AvailabilityStatus,
  type CountryEssentialProduct,
  type CountryEssentialsCatalogResponse,
  type ProductResearchResult,
} from '../../services/countryEssentialsApi';
import { roundMoney } from '../../lib/money';
import { useLanguage } from '../../i18n';
import { ShoppingCalculatorEmblem } from '../icons/OptionEmblems';
import { DiscountLiveMotion } from '../motion/OptionMotionVisuals';

interface GroceryEssentialsFinderProps {
  userId?: string;
  countryCode: string;
  currencyCode: string;
}

type FinderSubView = 'browse' | 'list' | 'smart';
type BrowseSort = 'value' | 'quality' | 'price_low';

const CATEGORY_ICONS: Record<EssentialCategoryId, React.ElementType> = {
  rice_staples: Wheat,
  cooking_oil: Droplets,
  vegetables: Leaf,
  dairy_eggs: Egg,
  personal_care: Sparkles,
  household: Home,
};

const CATEGORY_LABELS: Record<EssentialCategoryId | 'custom', string> = {
  rice_staples: 'Rice & Staples',
  cooking_oil: 'Cooking Oil',
  vegetables: 'Vegetables & Produce',
  dairy_eggs: 'Eggs, Milk & Protein',
  personal_care: 'Personal Care',
  household: 'Household Needs',
  custom: 'Custom Items',
};

function getBadgeTone(badge: string): string {
  switch (badge) {
    case 'Best Value':
      return 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/35';
    case 'Strong Value':
      return 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/35';
    case 'Premium Quality':
      return 'bg-amber-400/15 text-amber-300 border-amber-400/35';
    case 'Budget Basic':
      return 'bg-rose-400/15 text-rose-300 border-rose-400/30';
    default:
      return 'bg-white/[0.08] text-slate-200 border-white/15';
  }
}

function getAvailabilityTone(status: AvailabilityStatus): string {
  switch (status) {
    case 'widely_available':
      return 'bg-[#38BDF8]/12 text-[#38BDF8] border-[#38BDF8]/30';
    case 'seasonal':
      return 'bg-[#38BDF8]/12 text-[#38BDF8] border-[#38BDF8]/30';
    case 'limited':
      return 'bg-amber-400/12 text-amber-300 border-amber-400/30';
    case 'unavailable':
      return 'bg-rose-400/12 text-rose-300 border-rose-400/30';
    default:
      return 'bg-white/[0.06] text-slate-300 border-white/15';
  }
}

function getTierLabel(tier: EssentialProduct['tier']): string {
  if (tier === 'budget') return 'Budget Tier';
  if (tier === 'premium') return 'Premium Tier';
  return 'Balanced Tier';
}

function RatingBar({
  label,
  value,
  colorClass,
  icon: Icon,
}: {
  label: string;
  value: number;
  colorClass: string;
  icon: React.ElementType;
}) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="inline-flex items-center gap-1 text-slate-300">
          <Icon className="h-3 w-3 opacity-80" aria-hidden="true" />
          {label}
        </span>
        <span className="font-semibold tabular-nums text-white">{value.toFixed(1)} / 5.0</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export const GroceryEssentialsFinder: React.FC<GroceryEssentialsFinderProps> = ({
  userId,
  countryCode,
  currencyCode,
}) => {
  const { formatCurrency } = useLanguage();
  const selectableCountries = useMemo(() => listSelectableCountries(), []);

  // Selected country for live backend research (defaults to user's profile country)
  const [selectedCountry, setSelectedCountry] = useState<string>(
    () => (countryCode || 'US').toUpperCase()
  );

  useEffect(() => {
    if (countryCode && countryCode.toUpperCase() !== selectedCountry) {
      setSelectedCountry(countryCode.toUpperCase());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryCode]);

  const countryConfig = useMemo(
    () => getCountryShoppingConfig(selectedCountry),
    [selectedCountry]
  );

  // Use country's natural currency when user switches research country; fall back to prop currency
  const activeCurrency = useMemo(() => {
    if (selectedCountry === (countryCode || '').toUpperCase() && currencyCode) {
      return currencyCode.toUpperCase();
    }
    return (countryConfig.currencyCode || currencyCode || 'USD').toUpperCase();
  }, [selectedCountry, countryCode, currencyCode, countryConfig.currencyCode]);

  const decimals = useMemo(() => getCurrencyDecimals(activeCurrency), [activeCurrency]);
  const money = useCallback(
    (amount: number) => formatCurrency(amount, activeCurrency, decimals),
    [formatCurrency, activeCurrency, decimals]
  );

  // Live backend country catalog state
  const [catalogData, setCatalogData] = useState<CountryEssentialsCatalogResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string>('');
  const [showLiveSignals, setShowLiveSignals] = useState<boolean>(false);
  const catalogAbortRef = useRef<AbortController | null>(null);

  const loadCountryCatalog = useCallback(
    async (refresh = false) => {
      catalogAbortRef.current?.abort();
      const ctrl = new AbortController();
      catalogAbortRef.current = ctrl;
      setCatalogLoading(true);
      setCatalogError('');
      try {
        const res = await fetchCountryEssentialsCatalog({
          countryCode: selectedCountry,
          currencyCode: activeCurrency,
          refresh,
          signal: ctrl.signal,
        });
        if (!ctrl.signal.aborted) {
          setCatalogData(res);
        }
      } catch (err) {
        if (!ctrl.signal.aborted) {
          setCatalogError(
            err instanceof Error
              ? err.message
              : 'Could not reach live country pricing right now. Showing local reference.'
          );
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setCatalogLoading(false);
        }
      }
    },
    [selectedCountry, activeCurrency]
  );

  useEffect(() => {
    void loadCountryCatalog(false);
    return () => {
      catalogAbortRef.current?.abort();
    };
  }, [loadCountryCatalog]);

  // Unified live products list (falls back seamlessly to local catalog while loading)
  const activeProducts = useMemo<CountryEssentialProduct[]>(() => {
    if (catalogData && catalogData.products.length > 0) {
      return catalogData.products;
    }
    return ESSENTIALS_CATALOG.map((p) => ({
      ...p,
      estimatedUnitPrice: getEstimatedUnitPrice(p, activeCurrency),
      currencyCode: activeCurrency,
      countryCode: selectedCountry,
      availabilityStatus: p.id === 'veg-seasonal-mix' ? 'seasonal' : 'widely_available',
      availabilityLabel: `Available in ${countryConfig.countryName}`,
      localStores: ['Local Supermarkets'],
      priceSource: 'estimated_reference',
    }));
  }, [catalogData, activeCurrency, selectedCountry, countryConfig.countryName]);

  const productById = useMemo(
    () => new Map(activeProducts.map((p) => [p.id, p])),
    [activeProducts]
  );

  // On-demand live product availability & price research
  const [researchQuery, setResearchQuery] = useState('');
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState('');
  const [researchResult, setResearchResult] = useState<ProductResearchResult | null>(null);
  const researchAbortRef = useRef<AbortController | null>(null);

  const handleResearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = researchQuery.trim();
    if (clean.length < 2) {
      setResearchError('Enter a product name (at least 2 characters) to check availability.');
      return;
    }
    researchAbortRef.current?.abort();
    const ctrl = new AbortController();
    researchAbortRef.current = ctrl;
    setResearchLoading(true);
    setResearchError('');
    try {
      const res = await researchProductAvailabilityAndPrice({
        query: clean,
        countryCode: selectedCountry,
        currencyCode: activeCurrency,
        signal: ctrl.signal,
      });
      if (!ctrl.signal.aborted) {
        setResearchResult(res);
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setResearchError(
          err instanceof Error ? err.message : 'Unable to check this product right now.'
        );
      }
    } finally {
      if (!ctrl.signal.aborted) {
        setResearchLoading(false);
      }
    }
  };

  // Clear stale research card when country switches
  useEffect(() => {
    setResearchResult(null);
    setResearchError('');
  }, [selectedCountry]);

  // Sub-view navigation
  const [subView, setSubView] = useState<FinderSubView>('browse');

  // Persisted shopping list state keyed by userId + activeCurrency
  const [listItems, setListItems] = useState<ShoppingListItem[]>(() =>
    loadShoppingListState(userId, activeCurrency).items
  );
  const [budgetValue, setBudgetValue] = useState<number | null>(() =>
    loadShoppingListState(userId, activeCurrency).budget
  );
  const [budgetDraft, setBudgetDraft] = useState<string>(() => {
    const initial = loadShoppingListState(userId, activeCurrency).budget;
    return initial ? String(initial) : '';
  });

  useEffect(() => {
    const loaded = loadShoppingListState(userId, activeCurrency);
    setListItems(loaded.items);
    setBudgetValue(loaded.budget);
    setBudgetDraft(loaded.budget ? String(loaded.budget) : '');
  }, [userId, activeCurrency]);

  useEffect(() => {
    saveShoppingListState(userId, activeCurrency, {
      items: listItems,
      budget: budgetValue,
    });
  }, [userId, activeCurrency, listItems, budgetValue]);

  // Transient inline status feedback
  const [feedback, setFeedback] = useState<string | null>(null);
  const showFeedback = (message: string) => setFeedback(message);
  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 2600);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Browse & Compare controls
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<EssentialCategoryId | 'all'>('all');
  const [sortBy, setSortBy] = useState<BrowseSort>('value');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});

  // Shopping list UI state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<EssentialCategoryId | 'custom'>('custom');
  const [customQty, setCustomQty] = useState('1');
  const [customUnit, setCustomUnit] = useState('pcs');
  const [customPrice, setCustomPrice] = useState('');
  const [customFormError, setCustomFormError] = useState('');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceDraft, setEditingPriceDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Smart Recommendations controls
  const [household, setHousehold] = useState<HouseholdProfile>('family');
  const [priority, setPriority] = useState<RecommendationPriority>('value');
  const [smartCategory, setSmartCategory] = useState<EssentialCategoryId | 'all'>('all');
  const [smartBudgetDraft, setSmartBudgetDraft] = useState<string>(() => {
    const initial = loadShoppingListState(userId, activeCurrency).budget;
    return initial ? String(initial) : '';
  });

  const parsedSmartBudget = useMemo(() => {
    const n = Number(smartBudgetDraft);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [smartBudgetDraft]);

  const listItemByProductId = useMemo(() => {
    const map = new Map<string, ShoppingListItem>();
    for (const item of listItems) {
      if (item.productId) map.set(item.productId, item);
    }
    return map;
  }, [listItems]);

  const totals = useMemo(
    () => computeShoppingListTotals(listItems, budgetValue),
    [listItems, budgetValue]
  );

  const avgValueScore = useMemo(() => {
    if (activeProducts.length === 0) return 0;
    const sum = activeProducts.reduce((acc, p) => acc + p.valueRating, 0);
    return roundMoney(sum / activeProducts.length, 1);
  }, [activeProducts]);

  // Filtered & sorted catalog
  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeProducts.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.qualityAssessment.toLowerCase().includes(q) ||
        p.bestFor.toLowerCase().includes(q) ||
        CATEGORY_LABELS[p.category].toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'quality') {
        return b.qualityRating - a.qualityRating || b.valueRating - a.valueRating;
      }
      if (sortBy === 'price_low') {
        return a.estimatedUnitPrice - b.estimatedUnitPrice || b.valueRating - a.valueRating;
      }
      return b.valueRating - a.valueRating || b.qualityRating - a.qualityRating;
    });

    return sorted;
  }, [activeProducts, activeCategory, searchQuery, sortBy]);

  const compareProducts = useMemo(
    () =>
      compareIds
        .map((id) => productById.get(id))
        .filter((p): p is CountryEssentialProduct => Boolean(p)),
    [compareIds, productById]
  );

  // Feed live country-adapted prices into recommendEssentials
  const smartCatalogWithLivePrices = useMemo<EssentialProduct[]>(
    () =>
      activeProducts.map((p) => ({
        ...p,
        localPrices: { ...(p.localPrices || {}), [activeCurrency]: p.estimatedUnitPrice },
      })),
    [activeProducts, activeCurrency]
  );

  const smartResult = useMemo(
    () =>
      recommendEssentials({
        catalog: smartCatalogWithLivePrices,
        currencyCode: activeCurrency,
        budget: parsedSmartBudget,
        household,
        priority,
        category: smartCategory,
      }),
    [smartCatalogWithLivePrices, activeCurrency, parsedSmartBudget, household, priority, smartCategory]
  );

  // Handlers
  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= 3) {
        showFeedback('You can compare up to 3 products side by side.');
        return prev;
      }
      return [...prev, productId];
    });
  };

  const addCatalogProduct = (product: CountryEssentialProduct, quantityOverride?: number) => {
    const qtyToAdd =
      quantityOverride && quantityOverride > 0 ? quantityOverride : product.defaultQty;
    const unitPrice = product.estimatedUnitPrice;
    setListItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.id === existing.id ? { ...i, quantity: roundMoney(i.quantity + qtyToAdd, 2) } : i
        );
      }
      return [
        ...prev,
        {
          id: `item_${product.id}`,
          productId: product.id,
          name: product.name,
          category: product.category,
          unitShort: product.unitShort,
          quantity: qtyToAdd,
          unitPrice,
          checked: false,
          qualityRating: product.qualityRating,
          valueRating: product.valueRating,
        },
      ];
    });
    showFeedback(`Added ${product.name} to your shopping list.`);
  };

  const addResearchProductToList = (res: ProductResearchResult) => {
    const unitPrice =
      typeof res.observedUnitPrice === 'number' && res.observedUnitPrice > 0
        ? roundMoney(res.observedUnitPrice, decimals)
        : 0;
    const newItem: ShoppingListItem = {
      id: `research_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: res.query,
      category: 'custom',
      unitShort: 'unit',
      quantity: 1,
      unitPrice,
      checked: false,
      isCustomPrice: unitPrice === 0,
      qualityRating: res.qualityRating ?? undefined,
      valueRating: res.valueRating ?? undefined,
    };
    setListItems((prev) => [newItem, ...prev]);
    showFeedback(`Added ${res.query} (${res.countryName}) to your shopping list.`);
  };

  const adjustItemQuantity = (itemId: string, delta: number) => {
    setListItems((prev) =>
      prev
        .map((item) => {
          if (item.id !== itemId) return item;
          const next = roundMoney(item.quantity + delta, 2);
          if (next <= 0) return null;
          return { ...item, quantity: next };
        })
        .filter((i): i is ShoppingListItem => i !== null)
    );
  };

  const toggleItemChecked = (itemId: string) => {
    setListItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, checked: !item.checked } : item))
    );
  };

  const removeItem = (itemId: string) => {
    setListItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const saveInlinePrice = (itemId: string) => {
    const parsed = Number(editingPriceDraft);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setEditingPriceId(null);
      return;
    }
    setListItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, unitPrice: roundMoney(parsed, decimals), isCustomPrice: true }
          : item
      )
    );
    setEditingPriceId(null);
    showFeedback('Updated unit price for your local shop.');
  };

  const handleLoadSampleList = () => {
    const sample = createSampleHouseholdList(activeCurrency).map((item) => {
      const liveProd = item.productId ? productById.get(item.productId) : undefined;
      if (!liveProd) return item;
      return {
        ...item,
        name: liveProd.name,
        unitPrice: liveProd.estimatedUnitPrice,
      };
    });
    setListItems(sample);
    setConfirmClear(false);
    showFeedback(`Loaded sample ${countryConfig.countryName} household shopping list.`);
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    const qty = Number(customQty);
    const price = Number(customPrice);
    if (!trimmed) {
      setCustomFormError('Please enter a product name.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setCustomFormError('Quantity must be greater than 0.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setCustomFormError('Please enter a valid unit price.');
      return;
    }

    const newItem: ShoppingListItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      category: customCategory,
      unitShort: customUnit.trim() || 'pcs',
      quantity: roundMoney(qty, 2),
      unitPrice: roundMoney(price, decimals),
      checked: false,
      isCustomPrice: true,
    };
    setListItems((prev) => [newItem, ...prev]);
    setCustomName('');
    setCustomQty('1');
    setCustomPrice('');
    setCustomFormError('');
    setShowCustomForm(false);
    showFeedback(`Added ${trimmed} to your list.`);
  };

  const handleBudgetInputChange = (raw: string) => {
    setBudgetDraft(raw);
    if (raw.trim() === '') {
      setBudgetValue(null);
      return;
    }
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) {
      setBudgetValue(roundMoney(num, decimals));
    }
  };

  const handleAddRecommendedBundle = () => {
    const seen = new Set<EssentialCategoryId>();
    const chosen: Array<{ product: CountryEssentialProduct; qty: number }> = [];
    let running = 0;

    for (const rec of smartResult.recommendations) {
      const liveProd = productById.get(rec.product.id);
      if (!liveProd || seen.has(liveProd.category)) continue;
      if (
        liveProd.qualityRating < 3.6 &&
        smartResult.recommendations.some(
          (alt) => alt.product.category === liveProd.category && alt.product.qualityRating >= 4.0
        )
      ) {
        continue;
      }
      if (parsedSmartBudget === null || running + rec.estimatedCost <= parsedSmartBudget) {
        seen.add(liveProd.category);
        chosen.push({ product: liveProd, qty: rec.suggestedQty });
        running = roundMoney(running + rec.estimatedCost, 2);
      }
    }

    if (chosen.length === 0) {
      showFeedback('Increase your budget slightly to fit a full essentials bundle.');
      return;
    }

    setListItems((prev) => {
      const next = [...prev];
      for (const { product, qty } of chosen) {
        const idx = next.findIndex((i) => i.productId === product.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], quantity: qty, unitPrice: product.estimatedUnitPrice };
        } else {
          next.push({
            id: `item_${product.id}`,
            productId: product.id,
            name: product.name,
            category: product.category,
            unitShort: product.unitShort,
            quantity: qty,
            unitPrice: product.estimatedUnitPrice,
            checked: false,
            qualityRating: product.qualityRating,
            valueRating: product.valueRating,
          });
        }
      }
      return next;
    });

    if (parsedSmartBudget !== null && budgetValue === null) {
      setBudgetValue(parsedSmartBudget);
      setBudgetDraft(String(parsedSmartBudget));
    }

    showFeedback(`Added ${chosen.length} quality-first picks for ${countryConfig.countryName}.`);
    setSubView('list');
  };

  const getStepForItem = (item: ShoppingListItem): number => {
    if (item.productId) {
      const prod = productById.get(item.productId);
      if (prod) return prod.qtyStep;
    }
    return 1;
  };

  const marketTrend = catalogData?.marketTrend ?? 'stable';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 pb-24 pt-2 sm:px-6">
      {/* Header Banner with Live Country Selector */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative overflow-hidden rounded-2xl border border-[#38BDF8]/25 bg-[linear-gradient(155deg,#081731_0%,#061022_62%,#040915_100%)] p-5 shadow-[0_16px_40px_rgba(2,8,28,0.52)] sm:p-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.2),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-60 w-60 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.2),transparent_70%)]"
        />

        <div className="relative space-y-4">
          <div className="grid items-center gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center gap-2.5">
                <ShoppingCalculatorEmblem badge animated size={36} />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#BAE6FD]">
                  <span className="font-semibold text-white">Shopping Calculator</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-[#38BDF8]">Live Country Price &amp; Availability</span>
                </div>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                Grocery &amp; Daily Essentials Finder
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                Real backend research tailored to{' '}
                <strong className="text-white">{countryConfig.countryName}</strong> — showing
                products available locally, current market prices in{' '}
                <strong className="text-[#38BDF8]">{activeCurrency}</strong>, quality ratings, and
                smart shopping planning.
              </p>
            </div>

            <div className="lg:col-span-5">
              <DiscountLiveMotion variant="stage" active={catalogLoading} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-white/[0.08] bg-[#050C1B]/80 px-3 py-2.5">
                <p className="text-[11px] text-slate-400">Available Here</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-white">
                  {activeProducts.length}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#050C1B]/80 px-3 py-2.5">
                <p className="text-[11px] text-slate-400">Live Signals</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#38BDF8]">
                  {catalogLoading ? '…' : catalogData?.liveSignalsCount ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#050C1B]/80 px-3 py-2.5">
                <p className="text-[11px] text-slate-400">Est. Total</p>
                <p className="mt-0.5 truncate text-base font-bold tabular-nums text-[#38BDF8]">
                  {money(totals.estimatedTotal)}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#050C1B]/80 px-3 py-2.5">
                <p className="text-[11px] text-slate-400">Avg Value</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-white">
                  {avgValueScore.toFixed(1)}/5
                </p>
              </div>
            </div>

          {/* Country Selector + Refresh Bar */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#050C1B]/85 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="essentials-country-select"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200"
              >
                <Globe className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
                Research Country
              </label>
              <select
                id="essentials-country-select"
                value={selectedCountry}
                onChange={(e) => {
                  setSelectedCountry(e.target.value);
                  setCompareIds([]);
                }}
                className="min-h-[42px] rounded-xl border border-white/[0.12] bg-[#08142B] px-3 text-sm font-semibold text-white focus:border-[#38BDF8]/50 focus:outline-none"
              >
                {selectableCountries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name} ({c.currencyCode})
                  </option>
                ))}
              </select>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  marketTrend === 'falling'
                    ? 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]'
                    : marketTrend === 'rising'
                    ? 'border-amber-400/35 bg-amber-400/12 text-amber-300'
                    : 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]'
                }`}
              >
                {marketTrend === 'falling' ? (
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : marketTrend === 'rising' ? (
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {marketTrend === 'falling'
                  ? 'Prices Easing'
                  : marketTrend === 'rising'
                  ? 'Prices Rising'
                  : 'Stable Market'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {catalogData && catalogData.liveSignals.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowLiveSignals((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20"
                >
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  {showLiveSignals ? 'Hide' : 'View'} Live Price Updates (
                  {catalogData.liveSignals.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadCountryCatalog(true)}
                disabled={catalogLoading}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-semibold text-white hover:bg-white/[0.09] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${catalogLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Refresh Prices
              </button>
            </div>
          </div>

          {catalogError && (
            <p className="text-xs text-amber-300">{catalogError}</p>
          )}

          {/* Local Stores Summary */}
          {catalogData && catalogData.localStores.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
              <Store className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
              <span className="font-semibold text-slate-200">
                Typical stores in {catalogData.countryName}:
              </span>
              {catalogData.localStores.map((st) => (
                <span
                  key={st}
                  className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-slate-200"
                >
                  {st}
                </span>
              ))}
            </div>
          )}

          {/* Expandable Live Country Price Signals */}
          <AnimatePresence>
            {showLiveSignals && catalogData && catalogData.liveSignals.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-1 gap-2.5 border-t border-white/[0.08] pt-3 md:grid-cols-2">
                  {catalogData.liveSignals.slice(0, 6).map((sig) => (
                    <div
                      key={sig.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#050C1B] p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                          <span className="font-semibold text-[#38BDF8]">{sig.sourceName}</span>
                          {sig.observedPriceText && (
                            <span className="rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-2 py-0.5 font-bold text-[#38BDF8]">
                              {sig.observedPriceText}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold leading-snug text-white">{sig.title}</p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>{new Date(sig.publishedAt).toLocaleDateString()}</span>
                        <a
                          href={sig.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#38BDF8] hover:underline"
                        >
                          Read Source <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Live On-Demand Product Availability & Price Check */}
      <div className="rounded-2xl border border-[#38BDF8]/25 bg-[#08142B] p-4 space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold text-white">
            <MapPin className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
            Check Any Product Availability &amp; Current Price in {countryConfig.countryName}
          </h2>
          <span className="text-[11px] text-slate-400">
            Live backend research in {activeCurrency}
          </span>
        </div>

        <form onSubmit={handleResearchSubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={researchQuery}
              onChange={(e) => setResearchQuery(e.target.value)}
              placeholder={`e.g. "Miniket rice", "Soybean oil", "Olive oil", "Milk powder" in ${countryConfig.countryName}`}
              className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#050C1B] pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#38BDF8]/50 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={researchLoading}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-5 text-xs font-bold text-[#041226] transition hover:bg-[#7DD3FC] disabled:opacity-60"
          >
            {researchLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Researching…
              </>
            ) : (
              <>
                <Search className="h-4 w-4" aria-hidden="true" />
                Check Live Price
              </>
            )}
          </button>
        </form>

        {researchError && <p className="text-xs font-medium text-rose-400">{researchError}</p>}

        <AnimatePresence>
          {researchResult && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="rounded-xl border border-white/[0.1] bg-[#050C1B] p-4 space-y-3"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getAvailabilityTone(
                        researchResult.availabilityStatus
                      )}`}
                    >
                      {researchResult.availabilityLabel}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {researchResult.verificationMethod === 'live_web_and_news'
                        ? 'Verified via live web & market reports'
                        : researchResult.verificationMethod === 'live_news_signals'
                        ? 'Backed by live local market news'
                        : 'Reference estimate — verify locally'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white">{researchResult.query}</h3>
                </div>

                <div className="shrink-0 text-left sm:text-right">
                  <p className="text-[11px] text-slate-400">Current Market Estimate</p>
                  <p className="text-lg font-bold tabular-nums text-[#38BDF8]">
                    {researchResult.estimatedPriceRange || 'Verify at local store'}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-300">
                {researchResult.qualitySummary}
              </p>

              {(researchResult.qualityRating !== null || researchResult.valueRating !== null) && (
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/[0.06] bg-[#08142B] p-3 sm:grid-cols-2">
                  {researchResult.qualityRating !== null && (
                    <RatingBar
                      label="Quality Rating"
                      value={researchResult.qualityRating}
                      colorClass="bg-[#38BDF8]"
                      icon={Star}
                    />
                  )}
                  {researchResult.valueRating !== null && (
                    <RatingBar
                      label="Value for Money"
                      value={researchResult.valueRating}
                      colorClass="bg-[#38BDF8]"
                      icon={Award}
                    />
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-3 text-xs">
                {researchResult.commonLocalStores.length > 0 && (
                  <p className="text-slate-300">
                    <strong className="text-white">Stores in {researchResult.countryName}:</strong>{' '}
                    {researchResult.commonLocalStores.join(', ')}
                  </p>
                )}
                {researchResult.typicalLocalBrands.length > 0 && (
                  <p className="text-slate-300">
                    <strong className="text-white">Common brands:</strong>{' '}
                    {researchResult.typicalLocalBrands.join(', ')}
                  </p>
                )}
              </div>

              <p className="rounded-lg border border-[#38BDF8]/20 bg-[#38BDF8]/8 px-3 py-2 text-xs text-sky-200">
                {researchResult.recommendationNote}
              </p>

              {researchResult.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <span className="font-semibold text-slate-400">Sources:</span>
                  {researchResult.sources.slice(0, 4).map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[#38BDF8] hover:bg-white/[0.08]"
                    >
                      <span className="max-w-[160px] truncate">
                        {src.sourceName || src.title}
                      </span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={() => setResearchResult(null)}
                  className="min-h-[40px] rounded-xl border border-white/15 px-3.5 text-xs font-semibold text-slate-300 hover:bg-white/[0.06]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => addResearchProductToList(researchResult)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 text-xs font-bold text-[#041226] hover:bg-[#60A5FA]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add to Shopping List
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Transient Inline Feedback Banner */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-between gap-3 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-4 py-2.5 text-xs font-medium text-[#38BDF8]"
            role="status"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {feedback}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded-md p-1 text-[#38BDF8]/80 hover:bg-[#38BDF8]/15 hover:text-[#38BDF8]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inner 3-View Switcher */}
      <div
        role="tablist"
        aria-label="Essentials Finder views"
        className="grid grid-cols-3 gap-2 rounded-2xl border border-white/[0.08] bg-[#08142B] p-1.5"
      >
        {(
          [
            {
              id: 'browse' as const,
              label: 'Browse & Compare',
              shortLabel: 'Browse',
              icon: ShoppingBasket,
            },
            {
              id: 'list' as const,
              label: `Shopping List${totals.itemCount > 0 ? ` (${totals.itemCount})` : ''}`,
              shortLabel: `List${totals.itemCount > 0 ? ` (${totals.itemCount})` : ''}`,
              icon: ClipboardList,
            },
            {
              id: 'smart' as const,
              label: 'Smart Picks',
              shortLabel: 'Smart Picks',
              icon: Sparkles,
            },
          ]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubView(tab.id)}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-[#38BDF8]/15 text-[#38BDF8] ring-1 ring-[#38BDF8]/40 shadow-[0_0_20px_rgba(56,189,248,0.16)]'
                  : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-view Content */}
      <AnimatePresence mode="wait">
        {subView === 'browse' && (
          <motion.div
            key="browse"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="space-y-4"
          >
            {/* Search & Sort Controls */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#08142B] p-3.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Filter essentials available in ${countryConfig.countryName}...`}
                  className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#050C1B] pl-9 pr-9 text-sm text-white placeholder:text-slate-500 focus:border-[#38BDF8]/50 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="essentials-sort"
                  className="shrink-0 text-xs font-medium text-slate-400"
                >
                  Sort by
                </label>
                <select
                  id="essentials-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as BrowseSort)}
                  className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm font-medium text-white focus:border-[#38BDF8]/50 focus:outline-none"
                >
                  <option value="value">Best Value</option>
                  <option value="quality">Highest Quality</option>
                  <option value="price_low">Lowest Price</option>
                </select>
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`min-h-[44px] shrink-0 rounded-xl border px-3.5 text-xs font-semibold transition ${
                  activeCategory === 'all'
                    ? 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-white/[0.08] bg-[#08142B] text-slate-300 hover:border-white/20 hover:text-white'
                }`}
              >
                All Essentials ({activeProducts.length})
              </button>
              {ESSENTIAL_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.id];
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#38BDF8]'
                        : 'border-white/[0.08] bg-[#08142B] text-slate-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {cat.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Side-by-Side Comparison Tray */}
            {compareProducts.length > 0 && (
              <div className="rounded-2xl border border-[#38BDF8]/35 bg-[#08142B] p-4 shadow-[0_12px_36px_rgba(56,189,248,0.12)]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scale className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-white">
                      Side-by-Side Comparison ({compareProducts.length}/3)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareIds([])}
                    className="min-h-[36px] rounded-lg border border-white/10 px-3 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white"
                  >
                    Clear Compare
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-slate-400">
                        <th className="py-2 pr-3 font-medium">Factor</th>
                        {compareProducts.map((p) => (
                          <th key={p.id} className="min-w-[160px] py-2 pr-3 font-semibold text-white">
                            <div className="flex items-start justify-between gap-2">
                              <span>{p.name}</span>
                              <button
                                type="button"
                                onClick={() => toggleCompare(p.id)}
                                aria-label={`Remove ${p.name} from comparison`}
                                className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] text-slate-200">
                      <tr>
                        <td className="py-2.5 pr-3 text-slate-400">Est. Price</td>
                        {compareProducts.map((p) => (
                          <td key={p.id} className="py-2.5 pr-3 font-bold tabular-nums text-[#38BDF8]">
                            {money(p.estimatedUnitPrice)}{' '}
                            <span className="font-normal text-slate-400">{p.unitLabel}</span>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 text-slate-400">Availability</td>
                        {compareProducts.map((p) => (
                          <td key={p.id} className="py-2.5 pr-3 text-slate-200">
                            {p.availabilityLabel}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 text-slate-400">Quality Rating</td>
                        {compareProducts.map((p) => (
                          <td key={p.id} className="py-2.5 pr-3 font-semibold tabular-nums text-white">
                            {p.qualityRating.toFixed(1)} / 5.0
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 text-slate-400">Value Rating</td>
                        {compareProducts.map((p) => (
                          <td key={p.id} className="py-2.5 pr-3 font-semibold tabular-nums text-[#38BDF8]">
                            {p.valueRating.toFixed(1)} / 5.0
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 text-slate-400">Local Stores</td>
                        {compareProducts.map((p) => (
                          <td key={p.id} className="py-2.5 pr-3 text-slate-300">
                            {p.localStores.join(', ')}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 text-slate-400">Verdict</td>
                        {compareProducts.map((p) => {
                          const label = getValueLabel(p.valueRating, p.qualityRating);
                          return (
                            <td key={p.id} className="py-2.5 pr-3">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeTone(label)}`}
                              >
                                {label}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Product Grid */}
            {filteredCatalog.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#08142B] px-6 py-12 text-center">
                <ShoppingBasket className="mx-auto mb-3 h-8 w-8 text-slate-500" aria-hidden="true" />
                <p className="text-sm font-semibold text-white">No matching essentials found</p>
                <p className="mt-1 text-xs text-slate-400">
                  Try clearing your search or use Check Live Price above to research any item in{' '}
                  {countryConfig.countryName}.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredCatalog.map((product) => {
                  const badge = getValueLabel(product.valueRating, product.qualityRating);
                  const CatIcon = CATEGORY_ICONS[product.category];
                  const inCompare = compareIds.includes(product.id);
                  const listItem = listItemByProductId.get(product.id);
                  const expanded = Boolean(expandedCardIds[product.id]);

                  return (
                    <article
                      key={product.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#08142B] p-4 transition hover:border-white/[0.16]"
                    >
                      <div className="space-y-3">
                        {/* Top metadata row */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                            <CatIcon className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
                            {CATEGORY_LABELS[product.category]} · {getTierLabel(product.tier)}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeTone(badge)}`}
                          >
                            {badge}
                          </span>
                        </div>

                        {/* Availability pill */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${getAvailabilityTone(
                              product.availabilityStatus
                            )}`}
                          >
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            {product.availabilityLabel}
                          </span>
                          {product.priceSource === 'live_market_signal' && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                              Live market signal
                            </span>
                          )}
                        </div>

                        {/* Title + price */}
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-base font-bold leading-snug text-white">
                              {product.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-400">{product.subtitle}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-lg font-bold tabular-nums text-[#38BDF8]">
                              {money(product.estimatedUnitPrice)}
                            </p>
                            <p className="text-[11px] text-slate-400">Est. {product.unitLabel}</p>
                          </div>
                        </div>

                        {/* Live market note */}
                        {product.livePriceNote && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#38BDF8]/20 bg-[#38BDF8]/8 px-2.5 py-1.5 text-[11px] text-[#BAE6FD]">
                            <span>{product.livePriceNote}</span>
                            {product.liveSignal?.sourceUrl && (
                              <a
                                href={product.liveSignal.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold underline hover:text-white"
                              >
                                Source <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}

                        {/* Ratings */}
                        <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/[0.06] bg-[#050C1B]/75 p-3 sm:grid-cols-2">
                          <RatingBar
                            label="Quality Rating"
                            value={product.qualityRating}
                            colorClass="bg-[#38BDF8]"
                            icon={Star}
                          />
                          <RatingBar
                            label="Value for Money"
                            value={product.valueRating}
                            colorClass="bg-[#38BDF8]"
                            icon={Award}
                          />
                        </div>

                        <p className="text-xs leading-relaxed text-slate-300">
                          {product.qualityAssessment}
                        </p>

                        {/* Expandable Details */}
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCardIds((prev) => ({
                                ...prev,
                                [product.id]: !prev[product.id],
                              }))
                            }
                            className="inline-flex min-h-[32px] items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-[#BAE6FD]"
                          >
                            {expanded ? (
                              <>
                                Hide details <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                View strengths, stores &amp; trade-off{' '}
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>

                          {expanded && (
                            <div className="mt-2 space-y-2 rounded-xl border border-white/[0.06] bg-[#050C1B]/70 p-3 text-xs">
                              <p className="text-slate-300">
                                <span className="font-semibold text-white">Best for:</span>{' '}
                                {product.bestFor}
                              </p>
                              <p className="text-slate-300">
                                <span className="font-semibold text-white">
                                  Sold at ({countryConfig.countryName}):
                                </span>{' '}
                                {product.localStores.join(', ')}
                              </p>
                              <ul className="space-y-1">
                                {product.pros.map((pro) => (
                                  <li key={pro} className="flex items-start gap-1.5 text-sky-300">
                                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>{pro}</span>
                                  </li>
                                ))}
                              </ul>
                              <p className="flex items-start gap-1.5 text-amber-200/90">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>Trade-off: {product.tradeOff}</span>
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Actions */}
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                        <button
                          type="button"
                          onClick={() => toggleCompare(product.id)}
                          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                            inCompare
                              ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]'
                              : 'border-white/[0.1] bg-white/[0.03] text-slate-200 hover:bg-white/[0.08]'
                          }`}
                        >
                          <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                          {inCompare ? 'Comparing' : 'Compare'}
                        </button>

                        {listItem ? (
                          <div className="flex min-h-[44px] flex-1 items-center justify-between rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-1.5">
                            <button
                              type="button"
                              onClick={() => adjustItemQuantity(listItem.id, -product.qtyStep)}
                              aria-label={`Decrease quantity of ${product.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#38BDF8] hover:bg-[#38BDF8]/20"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="px-2 text-xs font-bold tabular-nums text-white">
                              {listItem.quantity} {listItem.unitShort}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustItemQuantity(listItem.id, product.qtyStep)}
                              aria-label={`Increase quantity of ${product.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#38BDF8] hover:bg-[#38BDF8]/20"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addCatalogProduct(product)}
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8] px-3 text-xs font-bold text-[#041226] transition hover:bg-[#60A5FA]"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            Add to List
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {subView === 'list' && (
          <motion.div
            key="list"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="space-y-4"
          >
            {/* Automatic Expense Calculator Card */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#08142B] p-4 sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-white sm:text-lg">
                    Smart Shopping List ({countryConfig.countryName})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Total expenses update automatically in {activeCurrency} whenever you add,
                    remove, or change quantities or local store prices.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSampleList}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-3.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Load Sample List
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustomForm((prev) => !prev)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3.5 text-xs font-bold text-[#041226] hover:bg-[#60A5FA]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Custom Item
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#38BDF8]/25 bg-[#050C1B] p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Estimated Total Cost</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[#38BDF8]">
                    {money(totals.estimatedTotal)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {totals.itemCount} items in list
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#050C1B] p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Purchased (Checked)</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[#38BDF8]">
                    {money(totals.checkedTotal)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {totals.checkedCount} of {totals.itemCount} completed
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#050C1B] p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Remaining to Buy</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                    {money(totals.remainingTotal)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">Unchecked items subtotal</p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#050C1B]/80 p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="shopping-budget-input"
                      className="text-xs font-semibold text-slate-200"
                    >
                      Shopping Budget Target ({activeCurrency})
                    </label>
                    <input
                      id="shopping-budget-input"
                      type="number"
                      min="0"
                      step={decimals === 0 ? '10' : '1'}
                      value={budgetDraft}
                      onChange={(e) => handleBudgetInputChange(e.target.value)}
                      placeholder="Set budget..."
                      className="min-h-[40px] w-32 rounded-lg border border-white/[0.12] bg-[#08142B] px-2.5 text-sm font-semibold tabular-nums text-white placeholder:text-slate-500 focus:border-[#38BDF8]/50 focus:outline-none"
                    />
                  </div>

                  {totals.budget !== null && totals.budgetDelta !== null && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        totals.budgetStatus === 'over'
                          ? 'text-rose-400'
                          : totals.budgetStatus === 'near'
                          ? 'text-amber-300'
                          : 'text-[#38BDF8]'
                      }`}
                    >
                      {totals.budgetDelta >= 0
                        ? `${money(totals.budgetDelta)} remaining under budget`
                        : `${money(Math.abs(totals.budgetDelta))} over budget`}
                    </span>
                  )}
                </div>

                {totals.budget !== null && (
                  <div className="mt-3 space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          totals.budgetStatus === 'over'
                            ? 'bg-rose-400'
                            : totals.budgetStatus === 'near'
                            ? 'bg-amber-300'
                            : 'bg-[#38BDF8]'
                        }`}
                        style={{ width: `${totals.budgetUsagePct}%` }}
                      />
                    </div>
                    <p className="text-[11px] tabular-nums text-slate-400">
                      {totals.budgetUsagePct}% of {money(totals.budget)} target planned
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Add Custom Item Form */}
            <AnimatePresence>
              {showCustomForm && (
                <motion.form
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  onSubmit={handleAddCustomItem}
                  className="space-y-3 rounded-2xl border border-[#38BDF8]/30 bg-[#08142B] p-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Add Custom Product</h3>
                    <button
                      type="button"
                      onClick={() => setShowCustomForm(false)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                      aria-label="Close custom item form"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Product name (e.g. Sugar)"
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm text-white placeholder:text-slate-500 focus:border-[#38BDF8]/50 focus:outline-none sm:col-span-2"
                    />
                    <select
                      value={customCategory}
                      onChange={(e) =>
                        setCustomCategory(e.target.value as EssentialCategoryId | 'custom')
                      }
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm text-white focus:border-[#38BDF8]/50 focus:outline-none"
                    >
                      <option value="custom">Custom Item</option>
                      {ESSENTIAL_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        value={customQty}
                        onChange={(e) => setCustomQty(e.target.value)}
                        placeholder="Qty"
                        className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm tabular-nums text-white focus:border-[#38BDF8]/50 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={customUnit}
                        onChange={(e) => setCustomUnit(e.target.value)}
                        placeholder="Unit"
                        className="min-h-[44px] w-20 rounded-xl border border-white/[0.1] bg-[#050C1B] px-2.5 text-sm text-white focus:border-[#38BDF8]/50 focus:outline-none"
                      />
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={customPrice}
                      onChange={(e) => setCustomPrice(e.target.value)}
                      placeholder={`Price/${customUnit || 'unit'}`}
                      className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm tabular-nums text-white placeholder:text-slate-500 focus:border-[#38BDF8]/50 focus:outline-none"
                    />
                  </div>

                  {customFormError && (
                    <p className="text-xs font-medium text-rose-400">{customFormError}</p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCustomForm(false)}
                      className="min-h-[44px] rounded-xl border border-white/10 px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.06]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="min-h-[44px] rounded-xl bg-[#38BDF8] px-5 text-xs font-bold text-[#041226] hover:bg-[#60A5FA]"
                    >
                      Save to List
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* List Items */}
            {listItems.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#08142B] px-6 py-12 text-center">
                <ClipboardList className="mx-auto mb-3 h-9 w-9 text-slate-500" aria-hidden="true" />
                <h3 className="text-base font-bold text-white">Your shopping list is empty</h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                  Load our starter {countryConfig.countryName} household list (Rice 5 kg, Cooking
                  oil 2 L, Eggs 12 pcs, Milk 2 L, Vegetables 3 kg) or add essentials from Browse
                  &amp; Compare.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleLoadSampleList}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 text-xs font-bold text-[#041226] hover:bg-[#60A5FA]"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Load Sample List
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubView('browse')}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white hover:bg-white/[0.08]"
                  >
                    Browse Products
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs text-slate-400">
                    Tap any unit price to customize for your local market.
                  </p>
                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
                    >
                      Clear List
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-rose-300">Clear all items?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setListItems([]);
                          setConfirmClear(false);
                          showFeedback('Shopping list cleared.');
                        }}
                        className="min-h-[36px] rounded-lg bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-400"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs font-medium text-slate-200 hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                {listItems.map((item) => {
                  const step = getStepForItem(item);
                  const lineTotal = roundMoney(item.quantity * item.unitPrice, 2);
                  const isEditingPrice = editingPriceId === item.id;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3.5 transition ${
                        item.checked
                          ? 'border-[#38BDF8]/25 bg-[#08142B]/60 opacity-80'
                          : 'border-white/[0.08] bg-[#08142B]'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleItemChecked(item.id)}
                            aria-label={
                              item.checked ? `Unmark ${item.name}` : `Mark ${item.name} purchased`
                            }
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                              item.checked
                                ? 'border-[#38BDF8] bg-[#38BDF8] text-[#041226]'
                                : 'border-white/25 bg-[#050C1B] text-transparent hover:border-[#38BDF8]'
                            }`}
                          >
                            <Check className="h-4 w-4 stroke-[3]" />
                          </button>

                          <div className="min-w-0">
                            <p
                              className={`text-sm font-semibold ${
                                item.checked ? 'text-slate-400 line-through' : 'text-white'
                              }`}
                            >
                              {item.name}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                              <span>{CATEGORY_LABELS[item.category]}</span>
                              <span>·</span>
                              {isEditingPrice ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={editingPriceDraft}
                                    onChange={(e) => setEditingPriceDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveInlinePrice(item.id);
                                      if (e.key === 'Escape') setEditingPriceId(null);
                                    }}
                                    autoFocus
                                    className="w-24 rounded-md border border-[#38BDF8]/50 bg-[#050C1B] px-2 py-0.5 text-xs tabular-nums text-white focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => saveInlinePrice(item.id)}
                                    className="rounded bg-[#38BDF8] px-2 py-0.5 text-[11px] font-bold text-[#041226]"
                                  >
                                    Save
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPriceId(item.id);
                                    setEditingPriceDraft(String(item.unitPrice));
                                  }}
                                  className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#38BDF8] hover:border-[#38BDF8]/40"
                                  title="Click to edit local shop unit price"
                                >
                                  {money(item.unitPrice)} / {item.unitShort}
                                  {item.isCustomPrice ? ' (custom)' : ' (edit)'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                          <div className="flex items-center rounded-xl border border-white/[0.1] bg-[#050C1B] p-0.5">
                            <button
                              type="button"
                              onClick={() => adjustItemQuantity(item.id, -step)}
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-white/[0.08]"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="min-w-[64px] px-2 text-center text-xs font-bold tabular-nums text-white">
                              {item.quantity} {item.unitShort}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustItemQuantity(item.id, step)}
                              aria-label={`Increase quantity of ${item.name}`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-white/[0.08]"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          <p className="min-w-[82px] text-right text-sm font-bold tabular-nums text-[#38BDF8]">
                            {money(lineTotal)}
                          </p>

                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] text-slate-400 hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Category Spend Breakdown */}
            {totals.byCategory.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#08142B] p-4">
                <h3 className="text-sm font-bold text-white">Category Spend Breakdown</h3>
                <div className="space-y-2.5">
                  {totals.byCategory.map((row) => (
                    <div key={row.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">
                          {CATEGORY_LABELS[row.category]}
                        </span>
                        <span className="tabular-nums text-slate-300">
                          <strong className="text-white">{money(row.total)}</strong> ({row.sharePct}
                          %)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#38BDF8]"
                          style={{ width: `${row.sharePct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {subView === 'smart' && (
          <motion.div
            key="smart"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="space-y-4"
          >
            {/* Recommendation Controls */}
            <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#08142B] p-4 sm:p-5">
              <div>
                <h2 className="text-base font-bold text-white sm:text-lg">
                  Smart Product Recommendations ({countryConfig.countryName})
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Ranked using products available in {countryConfig.countryName} and live{' '}
                  {activeCurrency} pricing — prioritizing quality and value for money instead of
                  simply picking the cheapest option.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <label htmlFor="smart-budget" className="text-xs font-medium text-slate-300">
                    Available Budget ({activeCurrency})
                  </label>
                  <input
                    id="smart-budget"
                    type="number"
                    min="0"
                    step={decimals === 0 ? '50' : '5'}
                    value={smartBudgetDraft}
                    onChange={(e) => setSmartBudgetDraft(e.target.value)}
                    placeholder="Optional target..."
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm tabular-nums text-white placeholder:text-slate-500 focus:border-[#38BDF8]/50 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="smart-household" className="text-xs font-medium text-slate-300">
                    Household Need
                  </label>
                  <select
                    id="smart-household"
                    value={household}
                    onChange={(e) => setHousehold(e.target.value as HouseholdProfile)}
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm text-white focus:border-[#38BDF8]/50 focus:outline-none"
                  >
                    <option value="solo">Student / Solo</option>
                    <option value="couple">Couple (2)</option>
                    <option value="family">Family (4+)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="smart-priority" className="text-xs font-medium text-slate-300">
                    Priority
                  </label>
                  <select
                    id="smart-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as RecommendationPriority)}
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm text-white focus:border-[#38BDF8]/50 focus:outline-none"
                  >
                    <option value="value">Best Value</option>
                    <option value="quality">Higher Quality</option>
                    <option value="balanced">Balanced</option>
                    <option value="budget">Stretch Budget</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="smart-cat" className="text-xs font-medium text-slate-300">
                    Category
                  </label>
                  <select
                    id="smart-cat"
                    value={smartCategory}
                    onChange={(e) =>
                      setSmartCategory(e.target.value as EssentialCategoryId | 'all')
                    }
                    className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#050C1B] px-3 text-sm text-white focus:border-[#38BDF8]/50 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {ESSENTIAL_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/8 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-slate-200">
                  <span className="font-bold text-white">Recommended Starter Bundle: </span>
                  <span className="font-bold tabular-nums text-[#38BDF8]">
                    {money(smartResult.starterBundleTotal)}
                  </span>{' '}
                  <span className="text-slate-300">
                    (available in {countryConfig.countryName}
                    {parsedSmartBudget ? ` inside ${money(parsedSmartBudget)}` : ''})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddRecommendedBundle}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 text-xs font-bold text-[#041226] hover:bg-[#60A5FA]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Recommended Bundle
                </button>
              </div>
            </div>

            {/* Ranked Recommendation Cards */}
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {smartResult.recommendations.map((rec, index) => {
                const liveProd = productById.get(rec.product.id);
                const alreadyInList = listItemByProductId.has(rec.product.id);
                return (
                  <article
                    key={rec.product.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#08142B] p-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#38BDF8]">
                          #{index + 1} · {rec.score}% Match
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeTone(rec.badge)}`}
                        >
                          {rec.badge}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-base font-bold text-white">{rec.product.name}</h3>
                          <p className="text-xs text-slate-400">
                            {CATEGORY_LABELS[rec.product.category]} · Suggested:{' '}
                            <strong className="text-slate-200">
                              {rec.suggestedQty} {rec.product.unitShort}
                            </strong>
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-lg font-bold tabular-nums text-[#38BDF8]">
                            {money(rec.estimatedCost)}
                          </p>
                          <p className="text-[11px] tabular-nums text-slate-400">
                            {money(rec.unitPrice)} / {rec.product.unitShort}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-300">{rec.reason}</p>

                      {rec.qualityWarning && (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-2.5 text-[11px] text-amber-200">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{rec.qualityWarning}</span>
                        </div>
                      )}

                      {!rec.withinBudget && parsedSmartBudget !== null && (
                        <p className="text-[11px] font-medium text-rose-300">
                          Exceeds your current single-item budget target of {money(parsedSmartBudget)}.
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                      <span className="text-[11px] tabular-nums text-slate-400">
                        Quality {rec.product.qualityRating.toFixed(1)} · Value{' '}
                        {rec.product.valueRating.toFixed(1)}
                      </span>
                      <button
                        type="button"
                        onClick={() => liveProd && addCatalogProduct(liveProd, rec.suggestedQty)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                          alreadyInList
                            ? 'border border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#38BDF8] hover:bg-[#38BDF8]/20'
                            : 'bg-[#38BDF8] text-[#041226] hover:bg-[#60A5FA]'
                        }`}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {alreadyInList ? 'Add More' : 'Add to List'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Nexora Promise Vision Banner */}
      <div className="rounded-2xl border border-[#38BDF8]/20 bg-gradient-to-r from-[#08142B] via-[#0B1A36] to-[#08142B] px-5 py-4 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#38BDF8]">
          Nexora&apos;s Promise
        </p>
        <p className="mt-1 text-sm font-bold text-white sm:text-base">
          Find What You Need. Understand Its Value. Spend Smarter. Save More.
        </p>
      </div>
    </div>
  );
};
