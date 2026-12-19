export type AppPage = 'home' | 'tools' | 'calculate' | 'discount' | 'investment';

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
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  countryCode: string;
  currencyCode: string;
  gender: string;
  profession: string;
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
  originalPriceText?: string;
  savingsText?: string;
  url?: string;
  notes?: string;
  countryCode: string;
  currencyCode: string;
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
  qualityInfo: string;
  imageUrl: string | null;
  retailerUrl: string | null;
  withinBudget?: boolean;
  lastVerifiedAt: string;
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

export type SettingsTab = 'appearance' | 'notifications' | 'help' | 'about' | 'legal';
