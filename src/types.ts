export type AppPage = 'home' | 'tools' | 'calculate' | 'discount' | 'investment' | 'learn' | 'ai';

export type PillarId = 'calculate' | 'discount' | 'investment';

export type CalculatorType =
  | 'income-expense'
  | 'budget'
  | 'savings'
  | 'compound-interest'
  | 'loan'
  | 'net-worth';

export type QualityLevel = 'High' | 'Medium' | 'Low';

export type RiskTier = 'Safe' | 'Medium' | 'High Risk';

export type InvestmentCategory =
  | 'Stocks'
  | 'ETFs'
  | 'Mutual Funds'
  | 'Gold'
  | 'Cryptocurrency';

export interface NotificationSettings {
  accountAlerts: boolean;
  productPriceAlerts: boolean;
  investmentUpdates: boolean;
  calculatorSummaries: boolean;
  pushEnabled?: boolean;
  marketUpdates?: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  countryCode: string;
  currencyCode: string;
  gender: string;
  profession: string;
  age?: number | null;
  religion?: string;
  avatarDataUrl: string | null;
  emailVerified: boolean;
  theme: 'dark' | 'light';
  notifications: NotificationSettings;
  createdAt: string;
  updatedAt: string;
}

export interface CalculatorRecord {
  id: string;
  userId: string;
  calculatorType: CalculatorType;
  title: string;
  currencyCode: string;
  inputs: Record<string, unknown>;
  summary: Record<string, string | number>;
  createdAt: string;
}

export interface SavedProduct {
  id: string;
  userId: string;
  name: string;
  retailer: string;
  priceText: string;
  numericPrice?: number;
  targetPrice?: number;
  originalPriceText?: string;
  savingsText?: string;
  category?: string;
  url?: string;
  imageUrl?: string;
  notes?: string;
  countryCode: string;
  currencyCode: string;
  priceAlertEnabled?: boolean;
  verifiedAt: string;
  createdAt: string;
}

export interface SavedInvestment {
  id: string;
  userId: string;
  assetName: string;
  symbol?: string;
  category: InvestmentCategory;
  riskLevel: string;
  horizon?: string;
  notes?: string;
  sourceUrl?: string;
  targetBuyPrice?: number;
  priceAlertEnabled?: boolean;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  userId: string;
  category: 'account' | 'calculate' | 'discount' | 'investment';
  description: string;
  createdAt: string;
}

export interface CitationSource {
  url: string;
  title: string;
}

export interface DiscoveredProduct {
  name: string;
  retailer: string;
  currentPrice: string;
  numericPrice?: number | null;
  originalPriceText?: string | null;
  savingsText?: string | null;
  rating?: number | null;
  reviewsCount?: number | null;
  qualityInfo: string;
  imageUrl: string | null;
  retailerUrl: string | null;
  withinBudget?: boolean;
  lastVerifiedAt: string;
  source?: string;
}

export interface MarketSnapshotResponse {
  configured: boolean;
  quote: {
    symbol: string;
    name: string;
    currency: string;
    price: number;
    change: number | null;
    changePercent: number | null;
    high: number | null;
    low: number | null;
    open: number | null;
    previousClose: number | null;
    updatedAt: string;
    provider: 'finnhub' | 'alphavantage';
    dataDelayNote: string;
  } | null;
  history: Array<{ date: string; close: number; volume?: number }>;
  fundamentals: {
    symbol: string;
    name: string;
    sector?: string;
    marketCap?: string;
    revenueTTM?: string;
    profitMargin?: string;
    debtToEquity?: string;
    peRatio?: string;
    week52High?: string;
    week52Low?: string;
    provider: 'finnhub' | 'alphavantage';
  } | null;
  news: Array<{
    headline: string;
    source: string;
    url: string;
    publishedAt: string;
    summary: string;
  }>;
  dataDelayNote: string;
}

export interface BudgetInvestmentOption {
  name: string;
  symbol: string;
  category: string;
  minimumEntry: string;
  suggestedAllocation: string;
  estimatedRangeNote: string;
  verifiedFacts: string;
  risksAndLimitations: string;
  potentialBenefits: string;
  horizonFit: string;
  fees?: string;
  sourceLabel?: string;
}

export interface ResearchedAsset {
  name: string;
  symbol: string;
  category?: string;
  currentPrice?: string;
  historicalPerformance?: string;
  riskLevel: string;
  advantages: string[];
  disadvantages: string[];
  investmentHorizon: string;
  fees?: string;
  sourceLabel?: string;
}

export type DiscountNewsCategory = 'ecommerce' | 'market' | 'grocery';

export interface DiscountNewsItem {
  id: string;
  title: string;
  summary: string;
  category: DiscountNewsCategory;
  country: string;
  impactTag: string;
  sourceUrl: string;
  publishedAt: string;
  hasDiscount?: boolean;
  source?: 'firestore' | 'live_web';
  sourceName?: string;
}

export type SettingsTab =
  | 'core-options'
  | 'appearance'
  | 'security'
  | 'profile'
  | 'save'
  | 'storage';

export type AppInfoModalType = 'help' | 'about' | 'feedback' | 'exit';

export type FeedbackCategory = 'bug' | 'feature' | 'improvement' | 'general';

